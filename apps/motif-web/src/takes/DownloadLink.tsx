import { Button, Icon } from '@cer10ai/spectrum'
import type { DragEvent } from 'react'
import { assetContentUrl, type Asset } from '../api'

const MIME_BY_FORMAT: Record<string, string> = {
  mid: 'audio/midi',
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
  pdf: 'application/pdf',
  musicxml: 'application/vnd.recordare.musicxml+xml',
}

export function mimeFor(asset: Asset): string {
  return MIME_BY_FORMAT[asset.format] ?? 'application/octet-stream'
}

/** A real download link that can also be dragged out of the page to the desktop or into Ableton Live. */
export function DownloadLink({ asset, label }: { asset: Asset; label: string }) {
  const href = assetContentUrl(asset.id, true)

  function onDragStart(event: DragEvent<HTMLAnchorElement>) {
    // Chrome-only `DownloadURL` drag data (`mime:filename:absolute-url`) makes the browser save a real file
    // when the link is dropped on the desktop or a native app. Other browsers ignore it and drag the URL.
    const filename = asset.filename.replaceAll(':', '-')
    const url = new URL(href, window.location.href).href
    event.dataTransfer.setData('DownloadURL', `${mimeFor(asset)}:${filename}:${url}`)
  }

  return (
    <Button
      variant="secondary"
      size="sm"
      href={href}
      download={asset.filename}
      draggable
      onDragStart={onDragStart}
    >
      <Icon name="download" size="sm" />
      {label}
    </Button>
  )
}
