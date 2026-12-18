export function LiveStatus({ id, message }: { id: string; message: string }) {
  return (
    <p className="sr-only" id={id} role="status" aria-live="polite">
      {message}
    </p>
  );
}
