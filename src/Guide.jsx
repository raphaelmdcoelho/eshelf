import { useState } from 'react'
import { Pagination } from '@grass-ds/react/pagination'
import { t, getLang } from './i18n.js'

// The manual's walkthrough. Screenshots are public/help/<language>/<image>.jpg; retake them when those screens change.
const STEPS = [
  { image: 'binders', title: '1. Binder', text: 'A binder is the largest group. Make one for each school year or course, for example “School 2026”. On the In binders tab, press Add new binder and pick a color.' },
  { image: 'subjects', title: '2. Subject', text: 'Open a binder and make one subject for each school subject, such as Math or History. Colors and tags (the # button) help you find them, for example everything that has an exam.' },
  { image: 'contents', title: '3. Contents', text: 'Inside a subject, the contents organize your notes by topic. Use Add item for each chapter or theme; numbering the names keeps the order of the classes clear.' },
  { image: 'page', title: '4. Pages', text: 'Each item has pages, where you take your notes with text, drawings, shapes, checklists and links. Keep one idea per page, and press Next on the last page to add another.' },
  { image: 'unbound', title: '5. Unbound pages', text: 'In a hurry, write on an unbound page. Later, use Add to subject to file it in the right subject: it becomes a new item in its contents.' },
]

export default function Guide() {
  const [n, setN] = useState(0)
  const step = STEPS[n]
  return (
    <>
      <p style={{ marginTop: 0 }}>{t('Organize your notes from the largest group to the smallest: binder, then subject, then pages listed in the contents.')}</p>
      <h3 style={{ margin: '0 0 8px' }}>{t(step.title)}</h3>
      <p>{t(step.text)}</p>
      <img src={`/help/${getLang()}/${step.image}.jpg`} alt={`${t('Screenshot')}: ${t(step.title)}`} width="1000" height="650" style={{ display: 'block', width: '100%', height: 'auto', border: '1px solid var(--gr-color-border-default)', borderRadius: 8 }} />
      <Pagination aria-label={t('Guide steps')} style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
        <Pagination.List>
          <Pagination.Item>
            <Pagination.Link as="button" type="button" aria-label={t('Previous step')} aria-disabled={n === 0} disabled={n === 0} onClick={() => setN(n - 1)}>{t('Previous')}</Pagination.Link>
          </Pagination.Item>
          {STEPS.map((s, i) => (
            <Pagination.Item key={s.image}>
              <Pagination.Link as="button" type="button" aria-label={t(s.title)} aria-current={i === n ? 'page' : undefined} onClick={() => setN(i)}>{i + 1}</Pagination.Link>
            </Pagination.Item>
          ))}
          <Pagination.Item>
            <Pagination.Link as="button" type="button" aria-label={t('Next step')} aria-disabled={n === STEPS.length - 1} disabled={n === STEPS.length - 1} onClick={() => setN(n + 1)}>{t('Next')}</Pagination.Link>
          </Pagination.Item>
        </Pagination.List>
      </Pagination>
    </>
  )
}
