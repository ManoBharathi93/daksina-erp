'use client';
import { useState } from 'react';
import Image from 'next/image';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import styles from '@/app/home.module.css';

export interface Capability { name: string; text: string; image: string; tag: string }

export function CapabilityCarousel({ items }: { items: Capability[] }) {
  const [active, setActive] = useState(0);
  return <div className={styles.capabilityCarousel}>
    <div className={styles.capabilityTrack}>{items.map((item, index) => {
      return <button key={item.name} type="button" className={`${styles.capabilitySlide} ${index === active ? styles.capabilityActive : ''}`} onClick={() => setActive(index)} onMouseEnter={() => setActive(index)} aria-label={`Show ${item.name}`} aria-pressed={index === active}>
        <Image src={item.image} alt="" fill sizes="(max-width: 760px) 90vw, 60vw" />
        <span className={styles.capabilityRailLabel}>{item.name}</span>
        <span className={styles.capabilityOverlay}><span className={styles.capabilityTag}>{item.tag}</span><strong>{item.name}</strong><span className={styles.capabilityDescription}>{item.text}</span></span>
      </button>;
    })}</div>
    <div className={styles.capabilityControls}><span>{String(active + 1).padStart(2, '0')} / {String(items.length).padStart(2, '0')}</span><div><button type="button" onClick={() => setActive((active - 1 + items.length) % items.length)} aria-label="Previous capability"><ArrowLeft size={18} /></button><button type="button" onClick={() => setActive((active + 1) % items.length)} aria-label="Next capability"><ArrowRight size={18} /></button></div><a href="#contact">Discuss a project <ArrowUpRight size={17} /></a></div>
  </div>;
}
