import buttons from '../../../components/shared/buttons.module.css'
import { Dialog } from '../../../components/shared/Dialog'
import { LoggedButton } from '../../../components/shared/logging/LoggedButton'
import { t } from '../../../i18n/t'
import { CsvImportOption } from './components/CsvImportOption'
import styles from './NewGameDialog.module.css'

/** The New Game sheet: build a game in the editor, or import one from CSV (Macpardy `NewGameView`). */
export function NewGameDialog({
  onBuildInEditor,
  onCancel,
}: {
  readonly onBuildInEditor: () => void
  readonly onCancel: () => void
}) {
  return (
    <Dialog
      name="Launch › New game"
      title={t('new_game.title')}
      onCancel={onCancel}
      width={860}
      actions={
        <LoggedButton location="New game › Cancel" className={buttons['button']} onClick={onCancel}>
          {t('common.cancel')}
        </LoggedButton>
      }
    >
      <div className={styles['options']}>
        <section className={styles['card']}>
          <h3 className={styles['cardTitle']}>▦ {t('new_game.editor.title')}</h3>
          <p className={styles['description']}>{t('new_game.editor.description')}</p>
          <LoggedButton
            location="New game › Build in editor"
            className={`${buttons['button']} ${buttons['gold']} ${buttons['large']}`}
            onClick={onBuildInEditor}
          >
            ✎ {t('new_game.editor.button')}
          </LoggedButton>
        </section>
        <CsvImportOption />
      </div>
    </Dialog>
  )
}
