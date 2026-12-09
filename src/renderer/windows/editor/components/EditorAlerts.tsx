import buttons from '../../../components/shared/buttons.module.css'
import { Dialog } from '../../../components/shared/Dialog'
import { LoggedButton } from '../../../components/shared/logging/LoggedButton'
import { t } from '../../../i18n/t'
import styles from '../BoardEditor.module.css'

/** The editor's alerts: one at a time, like SwiftUI's `.alert`s on the editor. */
export type EditorAlert =
  | { readonly kind: 'none' }
  /** Save needs a game title. */
  | { readonly kind: 'missingTitle' }
  /** Some fields still have default text: Keep Editing or Save Anyway. */
  | { readonly kind: 'unfilled'; readonly lines: readonly string[] }
  | { readonly kind: 'saveFailed'; readonly message: string }
  /** Saved: Play Now or Not Now. */
  | { readonly kind: 'saved' }
  /** Closing or quitting with unsaved edits: Save… / Don't Save / Cancel. */
  | { readonly kind: 'unsaved'; readonly title: string }

export interface EditorAlertActions {
  readonly dismiss: () => void
  readonly keepEditing: () => void
  readonly saveAnyway: () => void
  readonly playNow: () => void
  readonly notNow: () => void
  readonly saveBeforeClose: () => void
  readonly discardAndClose: () => void
  readonly cancelClose: () => void
}

export function EditorAlerts({
  alert,
  actions,
}: {
  readonly alert: EditorAlert
  readonly actions: EditorAlertActions
}) {
  switch (alert.kind) {
    case 'none':
      return null
    case 'missingTitle':
      return (
        <Dialog
          name="Editor › Incomplete alert"
          title={t('create.alert.incomplete_title')}
          message={t('create.validation.missing_title')}
          onCancel={actions.dismiss}
          actions={
            <LoggedButton
              location="Editor › Incomplete alert › OK"
              className={`${buttons['button']} ${buttons['gold']}`}
              autoFocus
              onClick={actions.dismiss}
            >
              {t('common.ok')}
            </LoggedButton>
          }
        />
      )
    case 'unfilled':
      return (
        <Dialog
          name="Editor › Unfilled fields alert"
          title={t('create.unfilled.alert.title')}
          onCancel={actions.keepEditing}
          actions={
            <>
              <LoggedButton
                location="Editor › Unfilled fields alert › Keep Editing"
                className={buttons['button']}
                autoFocus
                onClick={actions.keepEditing}
              >
                {t('create.unfilled.alert.keep_editing')}
              </LoggedButton>
              <LoggedButton
                location="Editor › Unfilled fields alert › Save Anyway"
                className={`${buttons['button']} ${buttons['gold']}`}
                onClick={actions.saveAnyway}
              >
                {t('create.unfilled.alert.save_anyway')}
              </LoggedButton>
            </>
          }
        >
          <ul className={styles['alertLines']}>
            {alert.lines.map((line, index) => (
              <li key={index}>{line}</li>
            ))}
          </ul>
        </Dialog>
      )
    case 'saveFailed':
      return (
        <Dialog
          name="Editor › Save failed alert"
          title={t('create.alert.save_failed_title')}
          message={t('create.alert.save_error_message', [alert.message])}
          onCancel={actions.dismiss}
          actions={
            <LoggedButton
              location="Editor › Save failed alert › OK"
              className={`${buttons['button']} ${buttons['gold']}`}
              autoFocus
              onClick={actions.dismiss}
            >
              {t('common.ok')}
            </LoggedButton>
          }
        />
      )
    case 'saved':
      return (
        <Dialog
          name="Editor › Board saved alert"
          title={t('edit.alert.play_title')}
          message={t('edit.alert.play_message')}
          onCancel={actions.notNow}
          actions={
            <>
              <LoggedButton
                location="Editor › Board saved alert › Not Now"
                className={buttons['button']}
                onClick={actions.notNow}
              >
                {t('edit.alert.not_now_action')}
              </LoggedButton>
              <LoggedButton
                location="Editor › Board saved alert › Play Now"
                className={`${buttons['button']} ${buttons['gold']}`}
                autoFocus
                onClick={actions.playNow}
              >
                {t('edit.alert.play_action')}
              </LoggedButton>
            </>
          }
        />
      )
    case 'unsaved':
      return (
        <Dialog
          name="Editor › Unsaved changes alert"
          title={
            alert.title === ''
              ? t('edit.alert.unsaved.title_untitled')
              : t('edit.alert.unsaved.title', [alert.title])
          }
          message={t('edit.alert.unsaved.message')}
          onCancel={actions.cancelClose}
          actions={
            <>
              <LoggedButton
                location="Editor › Unsaved changes alert › Don't Save"
                className={`${buttons['button']} ${buttons['destructive']}`}
                onClick={actions.discardAndClose}
              >
                {t('edit.alert.unsaved.discard')}
              </LoggedButton>
              <LoggedButton
                location="Editor › Unsaved changes alert › Cancel"
                className={buttons['button']}
                onClick={actions.cancelClose}
              >
                {t('common.cancel')}
              </LoggedButton>
              <LoggedButton
                location="Editor › Unsaved changes alert › Save"
                className={`${buttons['button']} ${buttons['gold']}`}
                autoFocus
                onClick={actions.saveBeforeClose}
              >
                {t('edit.alert.unsaved.save')}
              </LoggedButton>
            </>
          }
        />
      )
  }
}
