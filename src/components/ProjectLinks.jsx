import { FiArrowUpRight, FiGithub } from 'react-icons/fi'

// Role & tombol proyek; hanya muncul kalau datanya diisi di Projects.jsx
const ProjectLinks = ({ project: { title, role, demo, github } }) => (
  <>
    {role && (
      <p className="project-card__role">
        <b>Role</b> {role}
      </p>
    )}
    {(demo || github) && (
      <div className="project-card__links">
        {demo && (
          <a
            href={demo}
            className="project-card__link project-card__link--primary"
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Live demo ${title}`}
          >
            Live Demo <FiArrowUpRight aria-hidden="true" />
          </a>
        )}
        {github && (
          <a
            href={github}
            className="project-card__link"
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`GitHub ${title}`}
          >
            <FiGithub aria-hidden="true" /> GitHub
          </a>
        )}
      </div>
    )}
  </>
)

export default ProjectLinks
