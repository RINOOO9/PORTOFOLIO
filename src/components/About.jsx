import { useEffect, useRef } from 'react'
import { FaInstagram, FaLinkedinIn, FaGithub } from 'react-icons/fa'
import TypewriterText from './Animations/TypewriterText'
import AboutStory from './AboutStory'
import ProfileJourney from './ProfileJourney'
import ProfileLanyard from './ProfileLanyard'
import SkillConstellation from './SkillConstellation'

const About = () => {
  const sectionRef = useRef(null)

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible')
          } else {
            entry.target.classList.remove('visible')
          }
        })
      },
      { threshold: 0.1 }
    )

    const elements = sectionRef.current?.querySelectorAll('.fade-in, .fade-in-left, .fade-in-right')
    elements?.forEach((el) => observer.observe(el))

    return () => observer.disconnect()
  }, [])

  return (
    <section className="about section" id="tentang" ref={sectionRef}>
      <div className="container">
        <div className="about__grid">
          {/* Left Column - Lanyard + Profile Card */}
          <div className="about__left fade-in-left">
            <ProfileLanyard />

            <div className="about__profile-card">
              <ProfileJourney />
            </div>
          </div>

          {/* Right Column - Intro & Skills */}
          <div className="about__right fade-in-right">
            <div className="section-label">

              about me
            </div>
            <h2 className="section-title">
              <TypewriterText text="Hi, I'm Rifqi!" delay={100} />
            </h2>
            <SkillConstellation />
            <AboutStory />

            <div className="about__actions">
              <a href="#kontak" className="about__cta-link" onClick={(e) => {
                e.preventDefault()
                document.getElementById('kontak')?.scrollIntoView({ behavior: 'smooth' })
              }}>
                Contact Me
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </a>
              <div className="profile-card__socials">
                <a href="https://www.instagram.com/rifqinaufll_?igsh=MWxja25qMXZ4ZWVkcg%3D%3D&utm_source=qr" className="profile-card__social-link profile-card__social-link--instagram" title="Instagram"><FaInstagram /></a>
                <a href="https://www.linkedin.com/in/muhammad-rifqi-nauval-nibroos-92538a3ab" className="profile-card__social-link profile-card__social-link--linkedin" title="LinkedIn"><FaLinkedinIn /></a>
                <a href="https://github.com/rifqinauval2404-cmyk" className="profile-card__social-link profile-card__social-link--github" title="GitHub"><FaGithub /></a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

export default About
