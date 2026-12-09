import type { BuiltInGameItem } from '../../../../../shared/ipc'
import buttons from '../../../../components/shared/buttons.module.css'
import { Dialog } from '../../../../components/shared/Dialog'
import { LoggedButton } from '../../../../components/shared/logging/LoggedButton'
import { t } from '../../../../i18n/t'
import styles from './BuiltInGamePicker.module.css'

/**
 * The Play and Edit Board sheets: one button per built-in game, or load a file (Macpardy
 * `BuiltInGamePicker`).
 */
export function BuiltInGamePicker({
  title = t('launch.picker.play_title'),
  name = 'Launch › Game picker',
  games,
  onPick,
  onLoadFile,
  onCancel,
}: {
  readonly title?: string
  /** For the log lines: `Launch › Edit picker`. */
  readonly name?: string
  readonly games: readonly BuiltInGameItem[]
  readonly onPick: (game: BuiltInGameItem) => void
  readonly onLoadFile: () => void
  readonly onCancel: () => void
}) {
  return (
    <Dialog
      name={name}
      title={title}
      onCancel={onCancel}
      actions={
        <LoggedButton
          location={`${name} › Cancel`}
          className={buttons['button']}
          onClick={onCancel}
        >
          {t('common.cancel')}
        </LoggedButton>
      }
    >
      <div className={styles['list']}>
        {games.map((game) => (
          <LoggedButton
            key={game.id}
            location={`${name} › ${game.title}`}
            className={`${buttons['button']} ${buttons['large']} ${buttons['fullWidth']}`}
            onClick={() => {
              onPick(game)
            }}
          >
            {game.title}
          </LoggedButton>
        ))}
        <LoggedButton
          location={`${name} › Load my own file`}
          className={`${buttons['button']} ${buttons['large']} ${buttons['fullWidth']}`}
          onClick={onLoadFile}
        >
          {t('launch.picker.load_own_file')}
        </LoggedButton>
      </div>
    </Dialog>
  )
}
