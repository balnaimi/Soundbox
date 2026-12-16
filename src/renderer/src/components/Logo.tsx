import logo from '../assets/logo.svg'

interface Props {
  size?: number
  className?: string
  alt?: string
}

export default function Logo({ size = 40, className, alt = '' }: Props) {
  return (
    <img
      src={logo}
      width={size}
      height={size}
      className={className}
      alt={alt}
      draggable={false}
    />
  )
}
