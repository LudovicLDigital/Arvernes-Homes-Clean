/**
 * Champ texte avec libellé. Police 16px minimum pour éviter le zoom auto d'iOS.
 */
import { useId, type InputHTMLAttributes } from 'react'

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label: string
}

export function TextField({ label, className = '', ...rest }: Props) {
  const id = useId()
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label htmlFor={id} className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
        {label}
      </label>
      <input
        id={id}
        {...rest}
        className="min-h-12 rounded-xl bg-white px-4 text-base ring-1 ring-zinc-300 outline-none focus:ring-2 focus:ring-accent-600 disabled:opacity-60 dark:bg-zinc-900 dark:ring-zinc-700"
      />
    </div>
  )
}
