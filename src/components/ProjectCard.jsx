import { useRef } from 'react'
import ProjectLinks from './ProjectLinks'

const MAX_TILT = 9 // derajat

const ProjectCard = ({ project, delay }) => {
  const cardRef = useRef(null)

  // Posisi mouse ditulis ke CSS variable; gerakannya sendiri diurus CSS.
  // Dipasang di pembungkus yang diam supaya area hover tidak ikut miring.
  const handlePointerMove = (e) => {
    if (e.pointerType !== 'mouse') return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width
    const y = (e.clientY - rect.top) / rect.height
    const { style, classList } = cardRef.current
    style.setProperty('--tilt-x', `${(0.5 - y) * 2 * MAX_TILT}deg`)
    style.setProperty('--tilt-y', `${(x - 0.5) * 2 * MAX_TILT}deg`)
    style.setProperty('--shift-x', `${(x - 0.5) * -14}px`)
    style.setProperty('--shift-y', `${(y - 0.5) * -14}px`)
    style.setProperty('--glare-x', `${x * 100}%`)
    style.setProperty('--glare-y', `${y * 100}%`)
    classList.add('is-tilting')
  }

  const handlePointerLeave = () => {
    const { style, classList } = cardRef.current
    classList.remove('is-tilting')
    for (const name of ['--tilt-x', '--tilt-y', '--shift-x', '--shift-y']) style.removeProperty(name)
  }

  return (
    <div
      className="project-card-wrap fade-in"
      style={{ transitionDelay: delay }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <article className="project-card" ref={cardRef}>
        <div className="project-card__image-container">
          {project.image ? (
            <img src={project.image} alt={project.title} className="project-card__img" loading="lazy" decoding="async" />
          ) : (
            <div className="project-card__icon">{project.icon}</div>
          )}
        </div>
        <div className="project-card__content">
          <span className="project-card__category">{project.tags[0]}</span>
          <h3 className="project-card__title">{project.title}</h3>
          <p className="project-card__description">{project.description}</p>
          <ProjectLinks project={project} />
        </div>
      </article>
    </div>
  )
}

export default ProjectCard
