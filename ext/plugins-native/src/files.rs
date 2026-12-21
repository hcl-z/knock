use ignore::{WalkBuilder, WalkState};
use nsh_core::prelude::*;
use std::cmp::Ordering;
use std::collections::BinaryHeap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

/// File search index built from a parallel directory crawl.
#[module]
pub struct Files;

const MAGIC: &[u8; 8] = b"NSHFIDX1";
const SNAPSHOT_FILE: &str = "index.bin";

struct Entry {
    path: String,
    path_lower: String,
    name_lower: String,
    name_len: usize,
    is_dir: bool,
    mtime: i64,
    prior: i32,
    mask: u64,
}

struct State {
    started: bool,
    entries: Vec<Entry>,
    scope: String,
    data_dir: String,
    refreshing: bool,
    updated_at: i64,
}

static STATE: OnceLock<Mutex<State>> = OnceLock::new();

fn state() -> &'static Mutex<State> {
    STATE.get_or_init(|| {
        Mutex::new(State {
            started: false,
            entries: Vec::new(),
            scope: String::new(),
            data_dir: String::new(),
            refreshing: false,
            updated_at: 0,
        })
    })
}

fn home_dir() -> String {
    std::env::var("HOME")
        .or_else(|_| std::env::var("USERPROFILE"))
        .unwrap_or_else(|_| ".".to_owned())
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn char_bit(b: u8) -> u64 {
    let index = match b {
        b'a'..=b'z' => (b - b'a') as u32,
        b'0'..=b'9' => 26 + (b - b'0') as u32,
        b'.' => 36,
        b'-' => 37,
        b'_' => 38,
        _ => 39,
    };
    1u64 << index
}

fn name_mask(lower: &str) -> u64 {
    let mut mask = 0u64;
    for &byte in lower.as_bytes() {
        if byte >= 128 {
            return u64::MAX;
        }
        mask |= char_bit(byte);
    }
    mask
}

fn skip_dir_name(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    if lower.starts_with('.') {
        return true;
    }
    if matches!(
        lower.as_str(),
        "node_modules"
            | "target"
            | "build"
            | "dist"
            | "out"
            | "deriveddata"
            | "pods"
            | "__pycache__"
            | "venv"
            | "caches"
            | "logs"
    ) {
        return true;
    }
    lower.ends_with(".app")
        || lower.ends_with(".framework")
        || lower.ends_with(".bundle")
        || lower.ends_with(".xcassets")
        || lower.ends_with(".photoslibrary")
        || lower.ends_with(".rtfd")
}

fn prior_for(path: &Path, home: &Path) -> i32 {
    let relative = path.strip_prefix(home).unwrap_or(path);
    let mut depth = 0usize;
    let mut top = "";
    for component in relative.components() {
        if depth == 0 {
            if let Some(text) = component.as_os_str().to_str() {
                top = text;
            }
        }
        depth += 1;
    }
    if depth <= 3 || matches!(top, "Desktop" | "Documents" | "Downloads" | "Developer" | "Projects" | "Code") {
        2
    } else {
        1
    }
}

fn make_entry(path: &Path, is_dir: bool, mtime: i64, home: &Path) -> Entry {
    let path_string = path.to_string_lossy().into_owned();
    let name = path
        .file_name()
        .map(|value| value.to_string_lossy().into_owned())
        .unwrap_or_else(|| path_string.clone());
    let name_lower = name.to_lowercase();
    let path_lower = path_string.to_lowercase();
    let mask = name_mask(&name_lower);
    Entry {
        path: path_string,
        path_lower,
        name_lower,
        name_len: name.len(),
        is_dir,
        mtime,
        prior: prior_for(path, home),
        mask,
    }
}

fn crawl(home: &Path) -> Vec<Entry> {
    let home_filter = home.to_path_buf();
    let library_path = home.join("Library");
    let collected = Mutex::new(Vec::<Entry>::new());
    let threads = std::thread::available_parallelism()
        .map(|count| count.get().min(8))
        .unwrap_or(4);
    let mut builder = WalkBuilder::new(home);
    builder
        .hidden(true)
        .parents(false)
        .git_ignore(false)
        .git_global(false)
        .git_exclude(false)
        .ignore(false)
        .follow_links(false)
        .same_file_system(true)
        .threads(threads)
        .filter_entry(move |entry| {
            if entry.depth() == 0 {
                return true;
            }
            if entry.path_is_symlink() {
                return false;
            }
            let Some(file_type) = entry.file_type() else {
                return false;
            };
            let name = entry.file_name().to_string_lossy();
            if name.starts_with('.') {
                return false;
            }
            if file_type.is_dir() {
                if entry.path() == library_path || skip_dir_name(&name) {
                    return false;
                }
            }
            true
        });
    let walker = builder.build_parallel();
    walker.run(|| {
        Box::new(|result| {
            if let Ok(entry) = result {
                if entry.depth() == 0 || entry.path_is_symlink() {
                    return WalkState::Continue;
                }
                let Some(file_type) = entry.file_type() else {
                    return WalkState::Continue;
                };
                let is_dir = file_type.is_dir();
                let path = entry.path();
                let mtime = entry
                    .metadata()
                    .ok()
                    .and_then(|meta| meta.modified().ok())
                    .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
                    .map(|duration| duration.as_millis() as i64)
                    .unwrap_or(0);
                let item = make_entry(path, is_dir, mtime, &home_filter);
                if let Ok(mut list) = collected.lock() {
                    list.push(item);
                }
            }
            WalkState::Continue
        })
    });
    collected.into_inner().unwrap_or_default()
}

fn snapshot_path(data_dir: &str) -> Option<PathBuf> {
    if data_dir.is_empty() {
        None
    } else {
        Some(Path::new(data_dir).join("file-index").join(SNAPSHOT_FILE))
    }
}

fn save_snapshot(data_dir: &str, scope: &str, entries: &[Entry], updated_at: i64) {
    let Some(path) = snapshot_path(data_dir) else {
        return;
    };
    let Some(parent) = path.parent() else {
        return;
    };
    if std::fs::create_dir_all(parent).is_err() {
        return;
    }
    let mut buffer = Vec::with_capacity(entries.len() * 96 + 64);
    buffer.extend_from_slice(MAGIC);
    buffer.extend_from_slice(&(entries.len() as u32).to_le_bytes());
    buffer.extend_from_slice(&updated_at.to_le_bytes());
    let scope_bytes = scope.as_bytes();
    buffer.extend_from_slice(&(scope_bytes.len() as u32).to_le_bytes());
    buffer.extend_from_slice(scope_bytes);
    for entry in entries {
        buffer.push(u8::from(entry.is_dir));
        buffer.extend_from_slice(&entry.mtime.to_le_bytes());
        let path_bytes = entry.path.as_bytes();
        buffer.extend_from_slice(&(path_bytes.len() as u32).to_le_bytes());
        buffer.extend_from_slice(path_bytes);
    }
    let temporary = path.with_extension("bin.tmp");
    if std::fs::write(&temporary, &buffer).is_ok() {
        let _ = std::fs::rename(&temporary, &path);
    }
}

fn read_u32(data: &[u8], at: &mut usize) -> Option<u32> {
    let slice = data.get(*at..*at + 4)?;
    *at += 4;
    Some(u32::from_le_bytes([slice[0], slice[1], slice[2], slice[3]]))
}

fn read_i64(data: &[u8], at: &mut usize) -> Option<i64> {
    let slice = data.get(*at..*at + 8)?;
    *at += 8;
    let mut bytes = [0u8; 8];
    bytes.copy_from_slice(slice);
    Some(i64::from_le_bytes(bytes))
}

fn load_snapshot(data_dir: &str, scope: &str) -> Option<(Vec<Entry>, i64)> {
    let path = snapshot_path(data_dir)?;
    let data = std::fs::read(&path).ok()?;
    if data.len() < 8 || &data[0..8] != MAGIC {
        return None;
    }
    let mut at = 8usize;
    let count = read_u32(&data, &mut at)? as usize;
    let updated_at = read_i64(&data, &mut at)?;
    let scope_len = read_u32(&data, &mut at)? as usize;
    let stored_scope = std::str::from_utf8(data.get(at..at.checked_add(scope_len)?)?).ok()?;
    at += scope_len;
    if stored_scope != scope {
        return None;
    }
    let home = Path::new(scope);
    let mut entries = Vec::with_capacity(count.min(2_000_000));
    for _ in 0..count {
        let flags = *data.get(at)?;
        at += 1;
        let mtime = read_i64(&data, &mut at)?;
        let length = read_u32(&data, &mut at)? as usize;
        let bytes = data.get(at..at.checked_add(length)?)?;
        at += length;
        let path_string = String::from_utf8_lossy(bytes).into_owned();
        entries.push(make_entry(Path::new(&path_string), flags & 1 != 0, mtime, home));
    }
    Some((entries, updated_at))
}

fn spawn_crawl(scope: String, data_dir: String) {
    std::thread::spawn(move || {
        let home = PathBuf::from(&scope);
        let entries = crawl(&home);
        let updated_at = now_ms();
        if let Ok(mut current) = state().lock() {
            current.entries = entries;
            current.updated_at = updated_at;
            current.refreshing = false;
            if !data_dir.is_empty() {
                save_snapshot(&data_dir, &scope, &current.entries, updated_at);
            }
        }
    });
}

fn status_json(current: &State) -> String {
    let indexing = current.entries.is_empty() && current.refreshing;
    serde_json::json!({
        "started": current.started,
        "state": if indexing { "indexing" } else { "ready" },
        "entries": current.entries.len(),
        "refreshing": current.refreshing,
        "updatedAt": current.updated_at,
    })
    .to_string()
}

#[derive(Clone, Eq, PartialEq)]
struct HeapItem {
    score: i64,
    path_len: usize,
    idx: usize,
}

impl Ord for HeapItem {
    fn cmp(&self, other: &Self) -> Ordering {
        self.score
            .cmp(&other.score)
            .then_with(|| other.path_len.cmp(&self.path_len))
    }
}

impl PartialOrd for HeapItem {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

fn push_heap(heap: &mut BinaryHeap<HeapItem>, limit: usize, item: HeapItem) {
    if heap.len() < limit {
        heap.push(item);
    } else if let Some(worst) = heap.peek() {
        if item > *worst {
            heap.pop();
            heap.push(item);
        }
    }
}

fn is_separator(character: char) -> bool {
    matches!(character, ' ' | '\t' | '\n' | '-' | '_' | '.' | '/' | '\\' | '(' | ')' | '[' | ']')
}

fn is_boundary(lower: &str, pos: usize) -> bool {
    if pos == 0 || pos >= lower.len() {
        return true;
    }
    lower[..pos]
        .chars()
        .next_back()
        .map(is_separator)
        .unwrap_or(true)
}

fn is_end_boundary(lower: &str, end: usize) -> bool {
    if end >= lower.len() {
        return true;
    }
    lower[end..].chars().next().map(is_separator).unwrap_or(true)
}

fn terms_in_order(name: &str, terms: &[String]) -> bool {
    let mut from = 0usize;
    for term in terms {
        let Some(index) = name.get(from..).and_then(|rest| rest.find(term.as_str())) else {
            return false;
        };
        from += index + term.len();
        if from > name.len() {
            return false;
        }
    }
    true
}

fn entry_json(entry: &Entry) -> serde_json::Value {
    let path = Path::new(&entry.path);
    let name = path.file_name().and_then(|value| value.to_str()).unwrap_or(&entry.path);
    let dir = path.parent().map(|value| value.to_string_lossy().into_owned()).unwrap_or_default();
    serde_json::json!({
        "name": name,
        "path": entry.path,
        "dir": dir,
        "isDir": entry.is_dir,
        "mtime": entry.mtime,
    })
}

fn search_entries(entries: &[Entry], query: &str, limit: usize) -> Vec<serde_json::Value> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        let mut heap = BinaryHeap::<HeapItem>::with_capacity(limit + 1);
        for (idx, entry) in entries.iter().enumerate() {
            if entry.is_dir {
                continue;
            }
            push_heap(
                &mut heap,
                limit,
                HeapItem {
                    score: entry.mtime,
                    path_len: 0,
                    idx,
                },
            );
        }
        let mut items: Vec<HeapItem> = heap.into_vec();
        items.sort_by(|left, right| right.cmp(left));
        return items
            .into_iter()
            .filter_map(|item| entries.get(item.idx).map(entry_json))
            .collect();
    }

    let terms: Vec<String> = trimmed
        .split(|character: char| character.is_whitespace() || character == '/' || character == '\\')
        .filter(|term| !term.is_empty() && *term != "~")
        .map(|term| term.to_lowercase())
        .collect();
    if terms.is_empty() {
        return Vec::new();
    }
    let mut query_mask = 0u64;
    for term in &terms {
        for &byte in term.as_bytes() {
            if byte >= 128 {
                query_mask = u64::MAX;
                break;
            }
            query_mask |= char_bit(byte);
        }
        if query_mask == u64::MAX {
            break;
        }
    }
    let joined = terms.join(" ");
    let first = &terms[0];
    let mut heap = BinaryHeap::<HeapItem>::with_capacity(limit + 1);
    for (idx, entry) in entries.iter().enumerate() {
        if query_mask != u64::MAX && (entry.mask & query_mask) != query_mask {
            continue;
        }
        let mut name_hits = 0usize;
        let mut folder_hits = 0usize;
        let mut matched = true;
        for term in &terms {
            if entry.name_lower.contains(term.as_str()) {
                name_hits += 1;
            } else if entry.path_lower.contains(term.as_str()) {
                folder_hits += 1;
            } else {
                matched = false;
                break;
            }
        }
        if !matched || name_hits == 0 {
            continue;
        }
        let name = entry.name_lower.as_str();
        let mut score = 0i64;
        if name == joined {
            score += 4000;
        }
        if let Some(position) = name.find(first.as_str()) {
            if position == 0 {
                score += 2000;
            } else if is_boundary(name, position) {
                score += 1000;
            }
            if is_end_boundary(name, position + first.len()) {
                score += 500;
            }
        }
        if terms_in_order(name, &terms) {
            score += 1500;
        }
        if folder_hits > 0 {
            score -= 1200;
        }
        score += i64::from(entry.prior) * 800;
        score -= 4 * entry.name_len as i64;
        push_heap(
            &mut heap,
            limit,
            HeapItem {
                score,
                path_len: entry.path.len(),
                idx,
            },
        );
    }
    let mut items: Vec<HeapItem> = heap.into_vec();
    items.sort_by(|left, right| right.cmp(left));
    items
        .into_iter()
        .filter_map(|item| entries.get(item.idx).map(entry_json))
        .collect()
}

#[module]
impl Files {
    /// Starts the file index for the user's home directory.
    pub fn start(data_dir: String) -> String {
        let Ok(mut current) = state().lock() else {
            return "{}".to_owned();
        };
        if current.started {
            return status_json(&current);
        }
        current.started = true;
        let scope = home_dir();
        current.scope = scope.clone();
        current.data_dir = data_dir.clone();
        if let Some((entries, updated_at)) = load_snapshot(&data_dir, &scope) {
            current.entries = entries;
            current.updated_at = updated_at;
        }
        current.refreshing = true;
        let output = status_json(&current);
        drop(current);
        spawn_crawl(scope, data_dir);
        output
    }

    /// Searches indexed files by name and returns JSON hits.
    pub fn search(query: String, limit: u32) -> String {
        let Ok(current) = state().lock() else {
            return "[]".to_owned();
        };
        if !current.started {
            return "[]".to_owned();
        }
        let limit = (limit as usize).clamp(1, 200);
        let items = search_entries(&current.entries, &query, limit);
        serde_json::to_string(&items).unwrap_or_else(|_| "[]".to_owned())
    }

    /// Returns the file index status as JSON.
    pub fn status() -> String {
        match state().lock() {
            Ok(current) => status_json(&current),
            Err(_) => "{}".to_owned(),
        }
    }

    /// Rebuilds the file index in the background.
    pub fn refresh() -> String {
        let Ok(mut current) = state().lock() else {
            return "{}".to_owned();
        };
        if !current.started || current.refreshing {
            return status_json(&current);
        }
        current.refreshing = true;
        let scope = current.scope.clone();
        let data_dir = current.data_dir.clone();
        let output = status_json(&current);
        drop(current);
        spawn_crawl(scope, data_dir);
        output
    }
}
