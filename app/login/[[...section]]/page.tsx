import type { Metadata } from 'next'
import LoginForm from './LoginForm'

export const metadata: Metadata = {
  title: 'Sign in · RankTheProduct',
  description: 'Sign in with Google to rate foods or list products as a brand.',
}

export default function LoginPage() {
  return <LoginForm />
}