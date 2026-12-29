import type { Metadata } from 'next'
import { ProjectsClient } from './projects-client'

export const metadata: Metadata = { title: 'প্রকল্প' }

export default function ProjectsPage() {
  return <ProjectsClient />
}
