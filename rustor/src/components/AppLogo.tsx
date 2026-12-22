interface AppLogoProps {
  className: string
}

export default function AppLogo({ className }: AppLogoProps) {
  return <img src="/rustor-logo.png" alt="Rustor logo" draggable={false} className={className} />
}
