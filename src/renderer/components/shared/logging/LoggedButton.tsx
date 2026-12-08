import type { ButtonHTMLAttributes, MouseEvent } from 'react'
import { useLog } from '../../../logging/LogContext'

export interface LoggedButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Where the button is, for the `tap:` line: `Control › Timer › Pause`. */
  readonly location: string
}

/**
 * A `<button>` that writes a `tap: <location>` verbose-log line before running its action
 * (Macpardy `LoggedButton`). Use it for every press in the renderer.
 */
export function LoggedButton({ location, onClick, type = 'button', ...rest }: LoggedButtonProps) {
  const logger = useLog()
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    logger.tap(location)
    onClick?.(event)
  }
  // eslint-disable-next-line openpardy/logged-press -- this is the logged press
  return <button type={type} onClick={handleClick} {...rest} />
}
