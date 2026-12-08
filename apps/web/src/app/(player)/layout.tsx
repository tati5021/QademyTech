/** Full-window layout for the course player: no site header or footer, the player fills the screen. */
export default function PlayerLayout({ children }: { children: React.ReactNode }) {
  return <main className="flex h-dvh flex-col overflow-hidden">{children}</main>;
}
