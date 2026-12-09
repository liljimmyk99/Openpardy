import { useState } from 'react'
import type { CsvIssueItem } from '../../../../../shared/ipc'
import buttons from '../../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../../components/shared/logging/LoggedButton'
import { t } from '../../../../i18n/t'
import { useLog } from '../../../../logging/LogContext'
import styles from '../NewGameDialog.module.css'
import { CsvIssueList } from './CsvIssueList'

type CsvState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'invalid'; readonly issues: readonly CsvIssueItem[] }
  /** Imported, but some cells still hold the template's text: go back or continue. */
  | {
      readonly kind: 'warning'
      readonly title: string
      readonly clueCount: number
      readonly warnings: readonly CsvIssueItem[]
    }
  | { readonly kind: 'ready'; readonly title: string; readonly clueCount: number }

const IDLE: CsvState = { kind: 'idle' }

/**
 * Download the template, upload a filled-in CSV, then Save and Play (Macpardy
 * `CSVImportOption`). Main keeps the imported boards until they're saved.
 */
export function CsvImportOption() {
  const logger = useLog()
  const [state, setState] = useState<CsvState>(IDLE)
  const [status, setStatus] = useState<string>()

  const downloadTemplate = async () => {
    logger.nav(`file exporter 'CSV template' shown`)
    const result = await window.openpardy.csv.saveTemplate()
    logger.nav(`file exporter 'CSV template' ${result.kind}`)
    if (result.kind === 'saved') setStatus(t('new_game.csv.template_saved', [result.fileName]))
    else if (result.kind === 'failed') setStatus(t('new_game.csv.save_failed', [result.message]))
  }

  const upload = async () => {
    setState(IDLE)
    setStatus(undefined)
    logger.nav(`file importer 'CSV' shown`)
    const result = await window.openpardy.csv.upload()
    logger.nav(`file importer 'CSV' ${result.kind}`)
    switch (result.kind) {
      case 'cancelled':
        return
      case 'readFailed':
        setStatus(t('new_game.csv.read_failed', [result.message]))
        return
      case 'invalid':
        setState({ kind: 'invalid', issues: result.issues })
        return
      case 'ready':
        setState(
          result.warnings.length > 0
            ? {
                kind: 'warning',
                title: result.title,
                clueCount: result.clueCount,
                warnings: result.warnings,
              }
            : { kind: 'ready', title: result.title, clueCount: result.clueCount },
        )
    }
  }

  const saveAndPlay = async () => {
    logger.nav(`file exporter 'Imported board' shown`)
    const result = await window.openpardy.csv.saveAndPlay()
    logger.nav(`file exporter 'Imported board' ${result.kind}`)
    if (result.kind === 'failed') setStatus(t('new_game.csv.save_failed', [result.message]))
  }

  return (
    <section className={styles['card']}>
      <h3 className={styles['cardTitle']}>▦ {t('new_game.csv.title')}</h3>
      <p className={styles['description']}>{t('new_game.csv.description')}</p>
      <div className={styles['buttons']}>
        <LoggedButton
          location="New game › CSV › Download template"
          className={buttons['button']}
          onClick={() => {
            void downloadTemplate()
          }}
        >
          ⇩ {t('new_game.csv.download_template')}
        </LoggedButton>
        <LoggedButton
          location="New game › CSV › Upload CSV"
          className={`${buttons['button']} ${buttons['gold']}`}
          onClick={() => {
            void upload()
          }}
        >
          ⇧ {t('new_game.csv.upload')}
        </LoggedButton>
      </div>

      {status !== undefined && <p className={styles['status']}>{status}</p>}

      {state.kind === 'warning' && (
        <div className={styles['ready']}>
          <CsvIssueList issues={state.warnings} isWarning />
          <div className={styles['buttons']}>
            <LoggedButton
              location="New game › CSV › Template text warning › Cancel"
              className={buttons['button']}
              onClick={() => {
                setState(IDLE)
              }}
            >
              {t('common.cancel')}
            </LoggedButton>
            <LoggedButton
              location="New game › CSV › Template text warning › Continue anyway"
              className={`${buttons['button']} ${buttons['gold']}`}
              onClick={() => {
                setState({ kind: 'ready', title: state.title, clueCount: state.clueCount })
              }}
            >
              {t('new_game.csv.continue_anyway')}
            </LoggedButton>
          </div>
        </div>
      )}

      {state.kind === 'ready' && (
        <div className={styles['ready']}>
          <span>
            <span className={styles['correctIcon']}>✓</span>{' '}
            {t('new_game.csv.ready', [state.title, state.clueCount])}
          </span>
          <span className={styles['status']}>{t('new_game.csv.ready_detail')}</span>
          <LoggedButton
            location="New game › CSV › Save and play"
            className={`${buttons['button']} ${buttons['gold']} ${buttons['large']}`}
            onClick={() => {
              void saveAndPlay()
            }}
          >
            ▶ {t('new_game.csv.save_and_play')}
          </LoggedButton>
        </div>
      )}

      {state.kind === 'invalid' && <CsvIssueList issues={state.issues} />}
    </section>
  )
}
