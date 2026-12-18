interface EmptyStateProps {
  tittel: string
  tekst: string
  children?: React.ReactNode
}

export function EmptyState({ tittel, tekst, children }: EmptyStateProps) {
  return (
    <div className="tom-tilstand" role="status">
      <h2>{tittel}</h2>
      <p>{tekst}</p>
      {children && <div className="tom-tilstand__handlinger">{children}</div>}
    </div>
  )
}
