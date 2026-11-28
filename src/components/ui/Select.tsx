/** Liste déroulante native avec libellé (sélecteur natif iOS, le plus pratique au pouce). */
import { useId, type SelectHTMLAttributes } from 'react'

interface Props extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string
}

export function Select({ label, className = '', children, ...rest }: Props) {
  const id = useId()
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label htmlFor={id} className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
        {label}
      </label>
      <select
        id={id}
        {...rest}
        className="min-h-12 appearance-none rounded-xl bg-white px-4 text-base ring-1 ring-zinc-300 outline-none focus:ring-2 focus:ring-accent-600 disabled:opacity-60 dark:bg-zinc-900 dark:ring-zinc-700"
      >
        {children}
      </select>
    </div>
  )
}
