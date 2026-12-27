import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import TypewriterText from './Animations/TypewriterText'
import ExperienceMorph from './ExperienceMorph'
import MoonPhases from './MoonPhases'

const CircularGallery = lazy(() => import('./CircularGallery'))

const professionalExperience = [
  {
    role: 'IT Support',
    company: 'PT PLN (Persero) PLTGU Tanjung Batu',
    period: '2026',
    description: 'Membuat web sistem terintegrasi monitoring MCC untuk memudahkan pemantauan dan pengelolaan data, serta Membuat web untuk robot laser burung',
  },
  {
    role: 'Education & Documentation Coordinator',
    company: 'SMP TELKOM BANDUNG',
    period: '2026',
    description: 'Mengedukasi siswa/i tentang penggunaan AI yang baik dan pencegahan Phishing, serta mendokumentasikan kegiatan sekolah.',
  },
  {
    role: 'Data Entry',
    company: 'Dinas Pendidikan dan Kebudayaan',
    period: '2024',
    description: 'Mengelola administratif dan memvalidasi dokumen operasional kantor',
  },
]

// Dari yang paling awal ke yang terbaru: fase bulannya mengikuti urutan ini
const organizationExperience = [
  {
    id: 4,
    role: 'Anggota',
    organization: 'Fortran',
    period: '2024',
    description: 'Anggota aktif dalam kegiatan Fortran yang bergerak dalam bidang teknologi, inovasi dan pengembangan karakter.',
  },
  {
    id: 1,
    role: 'Anggota Divisi Pengembangan Karakter',
    organization: 'Budi Pekerti',
    period: '2024 - 2025',
    description: 'Ketua Pelaksana Webinar “Developing Strong Character for Future Leaders” (2025). Bendahara Seminar “How improve A Good Habit” (2025) ',
  },
  {
    id: 2,
    role: 'Anggota Divisi Logistik',
    organization: 'Intelekta',
    period: '2025',
    description: 'Bertanggung jawab atas pengelolaan inventaris, perlengkapan, dan logistik untuk seluruh kegiatan organisasi. Mengatur jadwal peminjaman dan memastikan ketersediaan alat untuk acara sekolah dan ekstrakurikuler.',
  },
  {
    id: 3,
    role: 'Anggota Divisi Sponsor dan Penggalangan dana.',
    organization: 'Investpreneur',
    period: '2026 - Sekarang',
    description: 'Bertanggung jawab mencari pendanaan untuk kegiatan organisasi.',
    live: true,
  },
]

const galleryItems = [
  {
    image: '/JahimDay.webp',
    text: 'HIMA IF'
  },
  {
    image: '/Pegabdian_Masyarakat.webp',
    text: 'Pengabdian Masyarakat'
  },
  {
    image: '/kwu.webp',
    text: 'Kewirausahaan'
  },
  {
    image: '/Ospek.webp',
    text: 'FORTRAN 2024 (Ospek)'
  },
  {
    image: '/Investpreneur.webp',
    text: 'Investpreneur'
  },
  {
    image: '/dokumpln.webp',
    text: 'Kerja Praktek PLTGU'
  }
]

const Experience = () => {
  const sectionRef = useRef(null)
  const galleryRef = useRef(null)
  const [showGallery, setShowGallery] = useState(false)

  // Galeri baru dimuat saat pengunjung sudah hampir sampai ke sana
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShowGallery(true)
          observer.disconnect()
        }
      },
      { rootMargin: '800px 0px' }
    )
    observer.observe(galleryRef.current)
    return () => observer.disconnect()
  }, [])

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
      { threshold: 0.08 }
    )

    const elements = sectionRef.current?.querySelectorAll('.fade-in')
    elements?.forEach((el) => observer.observe(el))

    return () => observer.disconnect()
  }, [])

  return (
    <section className="section" id="pengalaman" ref={sectionRef}>
      <div className="container">
        {/* Professional Experience Section */}
        <div className="experience fade-in" style={{ paddingTop: 0 }}>
          <div className="section-label">
            <span className="section-label__dot" />
            Experience
          </div>
          <h2 className="section-title">
            <TypewriterText text="Professional Experience" delay={80} />
          </h2>
          <p className="section-subtitle">
            Beberapa pencapaian dan peran profesional yang telah saya jalani.
          </p>

          <ExperienceMorph jobs={professionalExperience} />
        </div>

        {/* Organization Experience Section (fase bulan) */}
        <div className="org-experience fade-in">
          <div className="section-label">
            <span className="section-label__dot" />
            Leadership & Activity
          </div>
          <h2 className="section-title">
            <TypewriterText text="Organization Experience" delay={80} />
          </h2>
          <p className="section-subtitle">
            Keterlibatan saya dalam organisasi kampus maupun luar kampus untuk mengasah soft skill dan kolaborasi.
          </p>

          <MoonPhases items={organizationExperience} />
        </div>

        {/* Gallery Section */}
        <div className="gallery-section fade-in">
          <div className="section-label">
            <span className="section-label__dot" />
            Gallery
          </div>
          <h2 className="section-title">
            <TypewriterText text="Moments & Memories" delay={80} />
          </h2>
          <p className="section-subtitle">
            Kumpulan dokumentasi kegiatan organisasi dan pengalaman akademik selama masa kuliah.
          </p>
          <div className="gallery-container" ref={galleryRef}>
            {showGallery && (
              <Suspense fallback={null}>
                <CircularGallery items={galleryItems} bend={3} textColor="#ffffff" />
              </Suspense>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

export default Experience
