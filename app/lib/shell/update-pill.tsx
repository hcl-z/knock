import { Text, View, effect, signal } from 'nsh'
import type { JSX } from 'nsh'
import { renderIcon, type IconName } from '../icons'
import { UC } from './theme'
import {
  refs,
  updateCurrentVersion,
  updateError,
  updateNotesOpen,
  updatePhase,
  updateProgress,
  updateRelease,
  updateSpeed,
  type UpdatePhase,
} from './state'
import {
  cancelUpdateDownload,
  closeUpdateNotes,
  dismissUpdate,
  downloadUpdateNow,
  installUpdate,
  toggleUpdateNotes,
} from './updates'

const H = 48
const RADIUS = 24
const GAP = 10
const PAD_L = 8
const PAD_R = 10
const SWAP_MS = 160
const WIDTH_BEZIER = [0.32, 0.72, 0, 1] as [number, number, number, number]
const SPRING_CAPSULE = 'spring(420, 30, 1)'
const SPRING_NOTES = 'spring(420, 32, 1)'

type Tone = 'blue' | 'green' | 'red' | 'neutral'

function toneBg(tone: Tone) {
  if (tone === 'blue') return UC.blueSoft
  if (tone === 'green') return UC.greenSoft
  if (tone === 'red') return UC.redSoft
  return UC.neutralSoft
}

function toneFg(tone: Tone) {
  if (tone === 'blue') return UC.blueText
  if (tone === 'green') return UC.greenText
  if (tone === 'red') return UC.redText
  return UC.neutralText
}

function Bubble(props: { tone: Tone; icon: IconName; spin?: boolean; strokeWidth?: number }) {
  return (
    <View
      style={{
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        backgroundColor: toneBg(props.tone),
      }}
    >
      <View
        style={
          props.spin
            ? { animationName: 'spin', animationDuration: 900, animationIterationCount: 'infinite', animationTimingFunction: 'linear' }
            : undefined
        }
      >
        {renderIcon(props.icon, 16, toneFg(props.tone), props.strokeWidth)}
      </View>
    </View>
  )
}

function Title(props: { children: string }) {
  return <Text style={{ fontSize: 13, fontWeight: 500, lineHeight: 16, color: UC.title }}>{props.children}</Text>
}

function Sub(props: { children: string }) {
  return (
    <Text style={{ fontSize: 12, lineHeight: 15, color: UC.sub, fontVariant: 'tabular-nums' }}>{props.children}</Text>
  )
}

function Column(props: { children?: JSX.Element | JSX.Element[]; minWidth?: number }) {
  return (
    <View style={{ flexDirection: 'column', alignItems: 'flex-start', minWidth: props.minWidth, flexShrink: 0 }}>
      {props.children}
    </View>
  )
}

function PrimaryButton(props: {
  variant: 'blue' | 'green' | 'dark'
  label: string
  hint?: boolean
  icon?: IconName
  onPress: () => void
}) {
  const bg = () => (props.variant === 'blue' ? UC.blue : props.variant === 'green' ? UC.green : UC.darkBtn)
  const hover = () =>
    props.variant === 'blue' ? UC.blueHover : props.variant === 'green' ? UC.greenHover : UC.darkBtnHover
  const fg = () => (props.variant === 'dark' ? UC.darkBtnText : UC.white)
  return (
    <View
      onPress={props.onPress}
      role="button"
      accessibilityLabel={props.label}
      hoverStyle={{ backgroundColor: hover() }}
      activeStyle={{ scale: 0.95 }}
      style={{
        height: 32,
        borderRadius: 16,
        paddingLeft: 14,
        paddingRight: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        flexShrink: 0,
        backgroundColor: bg(),
      }}
    >
      {props.icon ? renderIcon(props.icon, 14, fg()) : null}
      <Text style={{ fontSize: 13, fontWeight: 500, color: fg() }}>{props.label}</Text>
      {props.hint ? (
        <View style={{ borderRadius: 4, paddingHorizontal: 4, backgroundColor: UC.hintBg }}>
          <Text style={{ fontSize: 10.5, lineHeight: 16, color: fg() }}>⌘U</Text>
        </View>
      ) : null}
    </View>
  )
}

function IconButton(props: { label: string; icon: IconName; active?: boolean; onPress: () => void; children?: JSX.Element }) {
  return (
    <View
      onPress={props.onPress}
      role="button"
      accessibilityLabel={props.label}
      hoverStyle={{ backgroundColor: UC.hoverSoft }}
      activeStyle={{ scale: 0.9 }}
      style={{
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        backgroundColor: props.active ? UC.hoverSoft : 'transparent',
      }}
    >
      {props.children ?? renderIcon(props.icon, 16, props.active ? UC.iconHover : UC.icon)}
    </View>
  )
}

function Ring(props: { value: () => number }) {
  return (
    <View style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <View
        style={{
          position: 'absolute',
          width: 28.6,
          height: 28.6,
          borderRadius: 14.3,
          backgroundImage: `conic-gradient(${UC.ringArc} 0deg ${props.value() * 3.6}deg, ${UC.ringTrack} ${props.value() * 3.6}deg 360deg)`,
          maskImage: 'radial-gradient(circle, transparent 10.8px, black 11.2px)',
        }}
      />
      {renderIcon('arrow-up', 14, UC.blue, 2.75)}
    </View>
  )
}

function releaseVersion() {
  return updateRelease()?.version ?? ''
}

function phaseContent(phase: UpdatePhase): JSX.Element | null {
  if (phase === 'checking') {
    return (
      <>
        <Bubble tone="neutral" icon="loader-2" spin />
        <Title>正在检查更新…</Title>
      </>
    )
  }
  if (phase === 'uptodate') {
    return (
      <>
        <Bubble tone="green" icon="check" strokeWidth={2.5} />
        <Title>已是最新版本</Title>
        <Sub>{`v${updateCurrentVersion()}`}</Sub>
      </>
    )
  }
  if (phase === 'available') {
    return (
      <>
        <Bubble tone="blue" icon="arrow-up" strokeWidth={2.5} />
        <Column>
          <Title>发现新版本</Title>
          <Sub>{`${updateCurrentVersion()} → ${releaseVersion()}`}</Sub>
        </Column>
        <IconButton label="更新说明" icon="chevron-up" active={updateNotesOpen()} onPress={toggleUpdateNotes}>
          <View
            style={{
              rotate: updateNotesOpen() ? 0 : 180,
              transitionProperty: 'transform',
              transitionDuration: 300,
            }}
          >
            {renderIcon('chevron-up', 16, updateNotesOpen() ? UC.iconHover : UC.icon)}
          </View>
        </IconButton>
        <PrimaryButton variant="blue" label="更新" hint onPress={downloadUpdateNow} />
        <IconButton label="稍后提醒" icon="x" onPress={dismissUpdate} />
      </>
    )
  }
  if (phase === 'downloading') {
    return (
      <>
        <Ring value={updateProgress} />
        <Column minWidth={116}>
          <Title>{`正在下载 ${releaseVersion()}`}</Title>
          <Sub>{`${Math.floor(updateProgress())}% · ${updateSpeed().toFixed(1)} MB/s`}</Sub>
        </Column>
        <IconButton label="取消下载" icon="x" onPress={cancelUpdateDownload} />
      </>
    )
  }
  if (phase === 'ready') {
    return (
      <>
        <Bubble tone="green" icon="check" strokeWidth={2.5} />
        <Column>
          <Title>更新已就绪</Title>
          <Sub>重启 Knock 即可完成</Sub>
        </Column>
        <PrimaryButton variant="green" label="重启并更新" hint icon="rotate-cw" onPress={installUpdate} />
        <IconButton label="稍后" icon="x" onPress={dismissUpdate} />
      </>
    )
  }
  if (phase === 'installing') {
    return (
      <>
        <Bubble tone="blue" icon="loader-2" spin />
        <Title>正在安装更新…</Title>
      </>
    )
  }
  if (phase === 'restarting') {
    return (
      <>
        <Bubble tone="blue" icon="rotate-cw" spin />
        <Title>正在重启 Knock…</Title>
      </>
    )
  }
  if (phase === 'done') {
    return (
      <>
        <Bubble tone="green" icon="check" strokeWidth={2.5} />
        <Column>
          <Title>{`已更新到 v${updateCurrentVersion()}`}</Title>
          <Sub>享受新功能吧 🎉</Sub>
        </Column>
      </>
    )
  }
  if (phase === 'error') {
    return (
      <>
        <Bubble tone="red" icon="alert-circle" />
        <Column>
          <Title>下载失败</Title>
          <Sub>{updateError()}</Sub>
        </Column>
        <PrimaryButton variant="dark" label="重试" hint onPress={downloadUpdateNow} />
        <IconButton label="关闭" icon="x" onPress={dismissUpdate} />
      </>
    )
  }
  return null
}

function NotesPopover(props: { shown: () => boolean }) {
  const release = updateRelease()
  const meta = [release?.date, release?.size].filter(Boolean).join(' · ')
  const notes = release?.notes ?? []
  return (
    <View
      style={{
        position: 'absolute',
        left: 0,
        bottom: H + 12,
        width: 340,
        padding: 16,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: UC.popoverBorder,
        backgroundColor: UC.popoverBg,
        backdropFilter: 'blur(40px)',
        boxShadow: `0 20px 50px ${UC.popoverShadow}`,
        transformOrigin: 'bottom left',
        opacity: props.shown() ? 1 : 0,
        translate: props.shown() ? [0, 0] : [0, 10],
        scale: props.shown() ? 1 : 0.97,
        transitionProperty: 'opacity, transform',
        transitionTimingFunction: SPRING_NOTES,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'column' }}>
          <Text style={{ fontSize: 15, fontWeight: 600, lineHeight: 18, color: UC.title }}>
            {`Knock ${release?.version ?? ''}`}
          </Text>
          <If when={meta !== ''}>
            <Text style={{ marginTop: 2, fontSize: 12, lineHeight: 15, color: UC.sub }}>{meta}</Text>
          </If>
        </View>
        <View style={{ borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: UC.blueSoft }}>
          <Text style={{ fontSize: 11, fontWeight: 500, lineHeight: 14, color: UC.blueText }}>新版本</Text>
        </View>
      </View>
      <View style={{ marginTop: 12, gap: 8 }}>
        {notes.map((note) => (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View
              style={{
                width: 4,
                height: 4,
                borderRadius: 2,
                marginTop: 7,
                flexShrink: 0,
                backgroundColor: UC.blue,
              }}
            />
            <Text style={{ fontSize: 13, lineHeight: 18, color: UC.notesText, flexShrink: 1 }}>{note}</Text>
          </View>
        ))}
      </View>
      <View style={{ marginTop: 16, flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
        <View
          onPress={dismissUpdate}
          role="button"
          accessibilityLabel="稍后提醒"
          hoverStyle={{ backgroundColor: UC.hoverSoft }}
          style={{
            height: 32,
            borderRadius: 16,
            paddingHorizontal: 14,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontSize: 13, fontWeight: 500, color: UC.neutralText }}>稍后提醒</Text>
        </View>
        <View
          onPress={downloadUpdateNow}
          role="button"
          accessibilityLabel="立即更新"
          hoverStyle={{ backgroundColor: UC.blueHover }}
          activeStyle={{ scale: 0.95 }}
          style={{
            height: 32,
            borderRadius: 16,
            paddingHorizontal: 14,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: UC.blue,
          }}
        >
          <Text style={{ fontSize: 13, fontWeight: 500, color: UC.white }}>立即更新</Text>
        </View>
      </View>
    </View>
  )
}

export function UpdatePill() {
  const capsuleWidth = signal<number | null>(null)
  const shownPhase = signal<UpdatePhase>('idle')
  const contentState = signal<'in' | 'shown' | 'out'>('shown')
  const capsuleShown = signal(false)
  const notesMounted = signal(false)
  const notesIn = signal(false)

  let swapTimer: ReturnType<typeof setTimeout> | null = null
  let enterTimer: ReturnType<typeof setTimeout> | null = null
  let showTimer: ReturnType<typeof setTimeout> | null = null
  let notesInTimer: ReturnType<typeof setTimeout> | null = null
  let notesOutTimer: ReturnType<typeof setTimeout> | null = null

  effect(() => {
    const phase = updatePhase()
    if (phase === shownPhase()) return
    if (swapTimer) clearTimeout(swapTimer)
    if (enterTimer) clearTimeout(enterTimer)
    contentState.set('out')
    swapTimer = setTimeout(() => {
      shownPhase.set(phase)
      contentState.set('in')
      enterTimer = setTimeout(() => contentState.set('shown'), 16)
    }, SWAP_MS)
  })

  effect(() => {
    const visible = updatePhase() !== 'idle'
    if (showTimer) clearTimeout(showTimer)
    if (visible) showTimer = setTimeout(() => capsuleShown.set(true), 16)
    else capsuleShown.set(false)
  })

  effect(() => {
    const open = updateNotesOpen() && updatePhase() === 'available'
    if (notesInTimer) clearTimeout(notesInTimer)
    if (notesOutTimer) clearTimeout(notesOutTimer)
    if (open) {
      notesMounted.set(true)
      notesInTimer = setTimeout(() => notesIn.set(true), 16)
    } else {
      notesIn.set(false)
      notesOutTimer = setTimeout(() => notesMounted.set(false), 260)
    }
  })

  function onContentLayout(width: number) {
    const next = Math.ceil(width)
    if (capsuleWidth() === next) return
    if (capsuleWidth() !== null) {
      refs.updatePill?.animateLayout({ type: 'bezier', bezier: WIDTH_BEZIER, duration: 500 })
    }
    capsuleWidth.set(next)
  }

  return (
    <View style={{ position: 'absolute', left: 66, bottom: 12, alignItems: 'flex-start' }}>
      <If when={notesMounted()}>
        <NotesPopover shown={notesIn} />
      </If>
      <View
        ref={(node) => {
          refs.updatePill = node
        }}
        style={{
          width: capsuleWidth() ?? undefined,
          height: H,
          borderRadius: RADIUS,
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: UC.capsuleBorder,
          backgroundColor: UC.capsuleBg,
          backdropFilter: 'blur(24px)',
          boxShadow: `0 6px 24px ${UC.capsuleShadow}`,
          opacity: capsuleShown() ? 1 : 0,
          translate: capsuleShown() ? [0, 0] : updatePhase() === 'idle' ? [0, 8] : [0, 12],
          scale: capsuleShown() ? 1 : updatePhase() === 'idle' ? 0.92 : 0.9,
          transformOrigin: 'left center',
          transitionProperty: 'opacity, transform',
          transitionTimingFunction: SPRING_CAPSULE,
          pointerEvents: updatePhase() === 'idle' ? 'none' : 'auto',
        }}
      >
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            right: 0,
            backgroundColor: UC.fill,
            transformOrigin: 'left center',
            scale: [updatePhase() === 'downloading' ? updateProgress() / 100 : 0, 1],
            opacity: updatePhase() === 'downloading' ? 1 : 0,
            transitionProperty: 'transform, opacity',
            transitionDuration: 150,
            transitionTimingFunction: 'linear',
          }}
        />
        <View
          onLayout={(event) => onContentLayout(event.bounds.size.width)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            height: '100%',
            gap: GAP,
            paddingLeft: PAD_L,
            paddingRight: PAD_R,
            alignSelf: 'flex-start',
            flexShrink: 0,
            opacity: contentState() === 'shown' ? 1 : 0,
            translate: contentState() === 'in' ? [8, 0] : contentState() === 'out' ? [-8, 0] : [0, 0],
            filter: contentState() === 'shown' ? 'blur(0px)' : 'blur(4px)',
            transitionProperty: 'opacity, transform',
            transitionDuration: SWAP_MS,
            transitionTimingFunction: 'ease-out',
          }}
        >
          {phaseContent(shownPhase())}
        </View>
      </View>
    </View>
  )
}
