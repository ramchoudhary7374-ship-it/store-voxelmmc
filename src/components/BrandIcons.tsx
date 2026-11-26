type P = { className?: string };

export function YouTubeIcon({ className = "h-5 w-5" }: P) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">
      <path d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2C.5 9 .5 12 .5 12s0 3 .5 4.8a3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1c.5-1.8.5-4.8.5-4.8s0-3-.5-4.8ZM9.8 15.2V8.8l5.7 3.2-5.7 3.2Z" />
    </svg>
  );
}

export function InstagramIcon({ className = "h-5 w-5" }: P) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function DiscordIcon({ className = "h-5 w-5" }: P) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor" fillRule="evenodd">
      <path d="M7 5.5c1.6-.7 3.2-1 5-1s3.4.3 5 1c1.8 2.6 2.8 5.7 2.8 9.5-1.5 1.2-3 1.9-4.6 2.3l-.9-1.5c.5-.2 1-.4 1.5-.7l-.4-.3a10.3 10.3 0 0 1-6.8 0l-.4.3c.5.3 1 .5 1.5.7l-.9 1.5C5.200 16.900 3.700 16.200 2.200 15 2.200 11.200 3.200 8.100 5 5.500ZM9.500 11.200a1.600 1.700 0 1 0 0 3.400 1.600 1.700 0 0 0 0-3.400ZM14.500 11.200a1.600 1.700 0 1 0 0 3.400 1.600 1.700 0 0 0 0-3.400Z" />
    </svg>
  );
}
