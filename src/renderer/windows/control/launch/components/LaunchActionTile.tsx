import { LoggedButton } from '../../../../components/shared/logging/LoggedButton'
import styles from './LaunchActionTile.module.css'

export interface LaunchActionTileProps {
  readonly title: string
  readonly caption: string
  /** A symbol standing in for the SF Symbol. */
  readonly icon: string
  /** The shortcut hint under the caption (the tile itself has no key binding). */
  readonly shortcut?: string | undefined
  readonly location: string
  readonly disabled?: boolean
  readonly help?: string
  readonly onPress: () => void
}

/** One of the launch screen's three big tiles (Macpardy `LaunchActionTile`). */
export function LaunchActionTile({
  title,
  caption,
  icon,
  shortcut,
  location,
  disabled = false,
  help,
  onPress,
}: LaunchActionTileProps) {
  return (
    <LoggedButton
      location={location}
      className={styles['tile']}
      disabled={disabled}
      title={help}
      onClick={onPress}
    >
      <span className={styles['header']}>{title}</span>
      <span className={styles['body']}>
        <span className={styles['icon']} aria-hidden="true">
          {icon}
        </span>
        <span className={styles['caption']}>{caption}</span>
        {shortcut !== undefined && <span className={styles['shortcut']}>{shortcut}</span>}
      </span>
    </LoggedButton>
  )
}
