import { HashRouter, Route, Routes } from 'react-router-dom'
import { lazyPage } from './app/lazyPage'
import { SoundProvider } from './sound/SoundProvider'
import { Shell } from './layout/Shell'
import { Home } from './zones/home/Home'
import { NotFound } from './zones/placeholder/Placeholder'

// Every zone and site page loads on first visit; Home and NotFound stay in the entry
// chunk. lazyPage imports a failed chunk again on "Try again" or the next visit (no full reload needed).
const StoryLab = lazyPage(() => import('./zones/practice/StoryLab'), 'StoryLab')
const LevelPath = lazyPage(() => import('./zones/levels/LevelPath'), 'LevelPath')
const LessonPlayer = lazyPage(() => import('./zones/levels/LessonPlayer'), 'LessonPlayer')
const ExpertMode = lazyPage(() => import('./zones/levels/ExpertMode'), 'ExpertMode')
const ChallengeHub = lazyPage(() => import('./zones/challenges/ChallengeHub'), 'ChallengeHub')
const ChallengePage = lazyPage(() => import('./zones/challenges/ChallengePage'), 'ChallengePage')
const CaseList = lazyPage(() => import('./zones/cases/CaseList'), 'CaseList')
const CaseStudy = lazyPage(() => import('./zones/cases/CaseStudy'), 'CaseStudy')
const Toolkit = lazyPage(() => import('./zones/toolkit/Toolkit'), 'Toolkit')
const Leaderboard = lazyPage(() => import('./zones/leaderboard/Leaderboard'), 'Leaderboard')
const MyWork = lazyPage(() => import('./zones/work/MyWork'), 'MyWork')
const References = lazyPage(() => import('./zones/site/References'), 'References')
const About = lazyPage(() => import('./zones/site/About'), 'About')
const Guide = lazyPage(() => import('./zones/site/Guide'), 'Guide')
const Privacy = lazyPage(() => import('./zones/site/Privacy'), 'Privacy')
const Accessibility = lazyPage(() => import('./zones/site/Accessibility'), 'Accessibility')
const Credits = lazyPage(() => import('./zones/site/Credits'), 'Credits')

export default function App() {
  return (
    <SoundProvider>
      <HashRouter>
        <Shell>
          {/* Shell puts these routes in ONE Suspense boundary (with RouteFocus) inside an error boundary. */}
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/practice" element={<StoryLab />} />
            <Route path="/challenges" element={<ChallengeHub />} />
            <Route path="/challenges/:id" element={<ChallengePage />} />
            <Route path="/cases" element={<CaseList />} />
            <Route path="/cases/:id" element={<CaseStudy />} />
            <Route path="/toolkit" element={<Toolkit />} />
            <Route path="/levels" element={<LevelPath />} />
            {/* Static route: React Router ranks it above the param route below. */}
            <Route path="/levels/expert" element={<ExpertMode />} />
            <Route path="/levels/:id" element={<LessonPlayer />} />
            <Route path="/leaderboard" element={<Leaderboard />} />
            <Route path="/my-work" element={<MyWork />} />
            <Route path="/references" element={<References />} />
            <Route path="/about" element={<About />} />
            <Route path="/guide" element={<Guide />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/accessibility" element={<Accessibility />} />
            <Route path="/credits" element={<Credits />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Shell>
      </HashRouter>
    </SoundProvider>
  )
}
