import { useEffect, useMemo, useState } from 'react'
import type { QuestionImage } from '../../../../core/model/questionImage'
import buttons from '../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../components/shared/logging/LoggedButton'
import { t } from '../../../i18n/t'
import { useLog } from '../../../logging/LogContext'
import styles from '../BoardEditor.module.css'

/** A blob URL for picture bytes, revoked when they change or the view goes away. */
function useBytesUrl(data: Uint8Array | undefined): string | undefined {
  const url = useMemo(
    () => (data === undefined ? undefined : URL.createObjectURL(new Blob([new Uint8Array(data)]))),
    [data],
  )
  useEffect(
    () => () => {
      if (url !== undefined) URL.revokeObjectURL(url)
    },
    [url],
  )
  return url
}

/**
 * Add, replace or remove a clue's picture (Macpardy `QuestionImageEditor`). Main shows the open
 * panel and imports the file: at most 25 MB, scaled to 1920 px, PNG if transparent else JPEG.
 */
export function QuestionImageEditor({
  image,
  location,
  onImport,
  onRemove,
}: {
  readonly image: QuestionImage | undefined
  /** `Editor › Round 1 › Category 2 › $400`. */
  readonly location: string
  readonly onImport: (data: Uint8Array, fileExtension: 'png' | 'jpg') => void
  readonly onRemove: () => void
}) {
  const logger = useLog()
  const [isImporting, setImporting] = useState(false)
  const [error, setError] = useState<string>()
  const url = useBytesUrl(image?.data)
  /** The preview URL that failed to decode, if the current one did. */
  const [unreadableUrl, setUnreadableUrl] = useState<string>()
  const unreadable = url !== undefined && url === unreadableUrl

  const pick = async () => {
    setImporting(true)
    setError(undefined)
    logger.nav(`file importer 'Question image' shown`)
    try {
      const result = await window.openpardy.editor.pickImage()
      logger.nav(`file importer 'Question image' ${result.kind}`)
      if (result.kind === 'imported') onImport(result.data, result.fileExtension)
      else if (result.kind === 'failed') setError(result.message)
    } finally {
      setImporting(false)
    }
  }

  return (
    <section className={styles['imageSection']}>
      <div className={styles['row']}>
        <span className={styles['label']}>{t('create.question.image_label')}</span>
        <span className={styles['hint']}>{t('create.question.image_hint')}</span>
        <span className={styles['spacer']} />
        {isImporting && (
          <span className={styles['hint']} aria-busy="true">
            …
          </span>
        )}
        <LoggedButton
          location={`${location} › ${image === undefined ? 'Add image' : 'Replace image'}`}
          className={buttons['button']}
          disabled={isImporting}
          onClick={() => {
            void pick()
          }}
        >
          {t(image === undefined ? 'create.question.image_add' : 'create.question.image_replace')}
        </LoggedButton>
        {image !== undefined && (
          <LoggedButton
            location={`${location} › Remove image`}
            className={`${buttons['button']} ${buttons['destructive']}`}
            disabled={isImporting}
            onClick={() => {
              setError(undefined)
              onRemove()
            }}
          >
            {t('create.question.image_remove')}
          </LoggedButton>
        )}
      </div>
      {error !== undefined && (
        <span className={styles['error']} role="alert">
          ⚠ {error}
        </span>
      )}
      {image !== undefined &&
        (url === undefined || unreadable ? (
          <div className={styles['placeholder']}>
            {t('create.question.image_preview_accessibility')}
          </div>
        ) : (
          <img
            className={styles['preview']}
            src={url}
            alt={t('create.question.image_preview_accessibility')}
            onError={() => {
              setUnreadableUrl(url)
            }}
          />
        ))}
    </section>
  )
}
