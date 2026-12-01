import { useCallback, useState } from 'react'
import { ApiError, uploadFile } from '../api'
import { formatBytes } from '../format'
import { navigate, takePath } from '../router'

export const AUDIO_ACCEPT = 'audio/*,.wav,.mp3,.m4a,.mp4,.aac,.webm,.ogg,.oga'

export function uploadErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.status) {
      case 413:
        return 'That file is too large to upload.'
      case 415:
        return 'That file type is not supported. Upload an audio file (WAV, MP3, M4A, WebM, Ogg or AAC).'
      case 422:
        return 'That file is empty or could not be read as audio.'
      case 429:
        return 'Too many takes are being processed right now. Try again shortly.'
    }
  }
  return 'The upload failed. Check your connection and try again.'
}

/** Uploads a recording or picked file, then opens the new take. */
export function useUpload(maxBytes: number | null) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const upload = useCallback(
    async (file: Blob, filename: string, source: 'capture' | 'upload') => {
      setError(null)
      if (maxBytes !== null && file.size > maxBytes) {
        setError(
          `That file is too large (${formatBytes(file.size)}). The limit is ${formatBytes(maxBytes)}.`,
        )
        return
      }
      setBusy(true)
      try {
        const result = await uploadFile(file, filename, source)
        navigate(takePath(result.project.id))
      } catch (err) {
        // A 401 is handled globally (back to sign in); keep the blob and message for everything else.
        setError(uploadErrorMessage(err))
      } finally {
        setBusy(false)
      }
    },
    [maxBytes],
  )

  return { busy, error, upload }
}
