import { Image, Text, View } from 'nsh'
import { ICONS } from './icons'
import { formatBytes } from './formats'
import { COLOR, type ButtonKind, type Item } from './model'
import {
  cancelItem,
  compressOne,
  copyAll,
  copyItem,
  handleReplace,
  handleReplaceAll,
  patchItem,
  retryFailed,
} from './state'

export function buttonStyle(kind: ButtonKind, disabled: boolean) {
  const base = {
    height: 32,
    paddingHorizontal: 15,
    borderRadius: 4,
    borderWidth: 1,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    flexShrink: 0,
  }
  if (kind === 'primary') {
    const bg = disabled ? '#a0cfff' : COLOR.primary
    return { ...base, backgroundColor: bg, borderColor: bg }
  }
  if (kind === 'warning') {
    const bg = disabled ? '#f3d19e' : COLOR.warning
    return { ...base, backgroundColor: bg, borderColor: bg }
  }
  return { ...base, backgroundColor: '#ffffff', borderColor: COLOR.border }
}

export function buttonHoverStyle(kind: ButtonKind, disabled: boolean) {
  if (disabled) return undefined
  if (kind === 'primary') return { backgroundColor: '#66b1ff', borderColor: '#66b1ff' }
  if (kind === 'warning') return { backgroundColor: '#ebb563', borderColor: '#ebb563' }
  return { backgroundColor: '#ecf5ff', borderColor: '#c6e2ff' }
}

export function buttonTextColor(kind: ButtonKind, disabled: boolean): string {
  if (kind === 'default') return disabled ? COLOR.placeholder : COLOR.textRegular
  return '#ffffff'
}

export function renderButton(
  kind: ButtonKind,
  label: string,
  disabled: boolean,
  marginLeft: number,
  onPress: () => void,
) {
  return (
    <View
      onPress={disabled ? undefined : onPress}
      hoverStyle={buttonHoverStyle(kind, disabled)}
      style={{ ...buttonStyle(kind, disabled), marginLeft }}
    >
      <Text
        hoverStyle={kind === 'default' && !disabled ? { color: COLOR.primary } : undefined}
        style={{ fontSize: 14, lineHeight: 14, color: buttonTextColor(kind, disabled) }}
      >
        {label}
      </Text>
    </View>
  )
}

export function computeTotal(items: Item[]) {
  const conflict = items.filter((item) => item.conflict).length
  const progressSum = items.reduce(
    (sum, item) => sum + (item.progress === 1 || item.error || item.canceled ? 1 : item.progress),
    0,
  )
  const totalSize = items.reduce((sum, item) => sum + item.size, 0)
  const totalSurplus = items.reduce((sum, item) => sum + (item.compressed ?? item.size), 0)
  const reduce = totalSize - totalSurplus
  const success = items.filter((item) => item.progress === 1).length
  const error = items.filter((item) => item.error).length
  const canceled = items.filter((item) => item.canceled).length
  const replaceable = items.filter((item) => item.progress === 1 && !item.replaced).length
  const compressing = items.length - conflict
  return {
    progress: compressing ? progressSum / compressing : 0,
    success,
    error,
    failed: error + conflict,
    reduce,
    ratio: reduce ? reduce / totalSize : 0,
    totalSize,
    totalSurplus,
    replaceable,
    complete: success + error + canceled + conflict === items.length && success > 0,
  }
}

export function renderRow(date: number, item: Item, idx: number) {
  const baseName = item.name.split(/[\\/]/).pop() ?? item.name
  const targetName = item.outputPath ? (item.outputPath.split(/[\\/]/).pop() ?? '') : ''
  const showArrow = Boolean(targetName) && targetName !== baseName
  const ext = (item.name.match(/\.([^.]+)$/)?.[1] ?? '').toUpperCase()
  const compressed = item.compressed
  const ratio = compressed ? ((compressed - item.size) / item.size) * 100 : 0
  const sizeDelta = compressed
    ? `${ratio >= 0 ? '+' : '-'}${Math.abs(ratio).toFixed(2)}%`
    : ''
  const overlay = item.error || item.canceled || Boolean(item.conflict)
  const overlayMsg = item.canceled ? '已取消' : item.conflict || item.msg
  const cancelDisabled =
    item.progress === 1 || item.canceled || item.error || Boolean(item.conflict)
  const copyDisabled = item.progress < 1
  const replaceDisabled = item.progress < 1 || item.replaced
  const progressWidth = `${item.progress * 100}%` as `${number}%`
  return (
    <View
      style={{
        position: 'relative',
        height: 56,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 20,
        backgroundColor: idx % 2 === 1 ? COLOR.fillDark : '#ffffff',
      }}
    >
      <View
        style={{
          position: 'absolute',
          left: 0,
          bottom: 0,
          width: progressWidth,
          height: 4,
          borderRadius: 2,
          backgroundImage:
            'linear-gradient(to right, #4ae3e7 33.3%, #29a9ef 33.4%, #29a9ef 66.3%, #0b73f7 66.4%)',
        }}
      />
      {item.previewFailed || !item.thumbUrl ? (
        <View
          style={{
            width: 30,
            height: 30,
            borderRadius: 4,
            backgroundColor: COLOR.fillDark,
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Text style={{ fontSize: 10, color: COLOR.textSecondary }}>{ext}</Text>
        </View>
      ) : (
        <Image
          src={item.thumbUrl}
          onError={() => patchItem(date, item.id, { previewFailed: true })}
          style={{ width: 30, height: 30, objectFit: 'contain', flexShrink: 0 }}
        />
      )}
      <Text
        style={{
          flex: 1,
          minWidth: 0,
          paddingLeft: 20,
          fontSize: 14,
          lineHeight: 21,
          color: COLOR.textPrimary,
          numberOfLines: 2,
          textOverflow: 'ellipsis',
        }}
      >
        {showArrow ? `${item.name} → ${targetName}` : item.name}
      </Text>
      <Text style={{ width: 90, flexShrink: 0, textAlign: 'center', fontSize: 14, color: COLOR.textPrimary }}>
        {formatBytes(item.size)}
      </Text>
      <Text style={{ width: 90, flexShrink: 0, textAlign: 'center', fontSize: 14, color: COLOR.textPrimary }}>
        {compressed ? formatBytes(compressed) : '-'}
      </Text>
      <Text
        style={{
          width: 90,
          flexShrink: 0,
          textAlign: 'center',
          fontSize: 14,
          color: sizeDelta ? (sizeDelta.startsWith('+') ? COLOR.danger : COLOR.success) : COLOR.textPrimary,
        }}
      >
        {sizeDelta || '-'}
      </Text>
      <View
        onPress={cancelDisabled ? undefined : () => cancelItem(date, item.id)}
        style={{ marginHorizontal: 4, padding: 5, flexShrink: 0 }}
      >
        <Image
          src={ICONS.circle_x}
          style={{ width: 22, height: 22, tintColor: cancelDisabled ? COLOR.placeholder : COLOR.textPrimary }}
        />
      </View>
      <View
        onPress={copyDisabled ? undefined : () => copyItem(date, item.id)}
        style={{ marginHorizontal: 4, padding: 5, flexShrink: 0 }}
      >
        <Image
          src={ICONS.copy}
          style={{ width: 22, height: 22, tintColor: copyDisabled ? COLOR.placeholder : COLOR.textPrimary }}
        />
      </View>
      <View
        onPress={replaceDisabled ? undefined : () => handleReplace(date, item.id)}
        style={{ marginHorizontal: 4, padding: 5, flexShrink: 0 }}
      >
        <Image
          src={ICONS.arrow_right_left}
          style={{ width: 22, height: 22, tintColor: replaceDisabled ? COLOR.placeholder : COLOR.textPrimary }}
        />
      </View>
      {overlay ? (
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
            zIndex: 2,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 16,
            backgroundColor: 'rgba(0,0,0,0.7)',
          }}
        >
          <Text style={{ fontSize: 14, lineHeight: 21, color: '#cccccc', textAlign: 'center' }}>
            {overlayMsg}
          </Text>
          {!item.conflict ? (
            <View onPress={() => void compressOne(date, item.id)} style={{ padding: 4 }}>
              <Image src={ICONS.refresh_cw} style={{ width: 22, height: 22, tintColor: '#cccccc' }} />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}

export function renderFooter(date: number, items: Item[]) {
  const total = computeTotal(items)
  const ratioColor =
    total.reduce > 0 ? COLOR.success : total.reduce < 0 ? COLOR.danger : COLOR.textPrimary
  const ratioSign = total.reduce > 0 ? '-' : total.reduce < 0 ? '+' : ''
  const progressWidth = `${total.progress * 100}%` as `${number}%`
  return (
    <View
      style={{
        position: 'relative',
        height: 50,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        backgroundColor: '#ffffff',
      }}
    >
      <View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: progressWidth,
          height: 5,
          borderRadius: 2,
          backgroundColor: COLOR.activeTab,
        }}
      />
      <Text
        style={{
          fontSize: 14,
          color: COLOR.textSecondary,
          flexShrink: 999,
          minWidth: 0,
          numberOfLines: 1,
          textOverflow: 'ellipsis',
        }}
      >
        {'完成 '}
        <Text style={{ color: COLOR.textPrimary }}>{`${Math.floor(total.progress * 100)}%`}</Text>
      </Text>
      <Text style={{ fontSize: 14, color: COLOR.textSecondary, marginLeft: 16, flexShrink: 0 }}>
        {'成功 '}
        <Text style={{ color: COLOR.textPrimary }}>{total.success}</Text>
      </Text>
      <Text
        style={{
          fontSize: 14,
          color: total.failed > 0 ? COLOR.danger : COLOR.textSecondary,
          marginLeft: 16,
          flexShrink: 0,
        }}
      >
        {'失败 '}
        <Text style={{ color: total.failed > 0 ? COLOR.danger : COLOR.textPrimary }}>{total.failed}</Text>
      </Text>
      <View style={{ flex: 1, minWidth: 0 }} />
      <Text
        style={{
          fontSize: 14,
          color: COLOR.textPrimary,
          marginLeft: 24,
          minWidth: 0,
          numberOfLines: 1,
          textOverflow: 'ellipsis',
        }}
      >
        {`${formatBytes(total.totalSize)} `}
        <Text style={{ color: COLOR.textSecondary }}>→</Text>
        {` ${formatBytes(total.totalSurplus)}`}
      </Text>
      <Text
        style={{
          fontSize: 14,
          color: ratioColor,
          marginLeft: 24,
          flexShrink: 0,
          numberOfLines: 1,
        }}
      >
        {`${ratioSign}${(Math.abs(total.ratio) * 100).toFixed(2)}%`}
      </Text>
      <View style={{ marginLeft: 24, flexDirection: 'row', alignItems: 'center', flexShrink: 0 }}>
        {total.error > 0
          ? renderButton('warning', '重试失败', false, 0, () => void retryFailed(date))
          : null}
        {renderButton(
          'primary',
          '覆盖原图',
          !total.complete || !total.replaceable,
          total.error > 0 ? 12 : 0,
          () => handleReplaceAll(date),
        )}
        {renderButton('primary', '复制所有', !total.complete, 12, () => copyAll(date))}
      </View>
    </View>
  )
}
