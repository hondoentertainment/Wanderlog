import React from 'react';
import type { TravelLocation } from '../types';
import { formatVisitDate } from '../utils/dates';
import { Button } from './Button';
import { StarRating } from './StarRating';

interface MemoryDetailProps {
  location: TravelLocation;
  onBack: () => void;
  onMap: () => void;
  onEdit: () => void;
  onShare: () => void;
  onDelete: () => void;
}

const Tags: React.FC<{ title: string; items: string[]; tone: string }> = ({ title, items, tone }) =>
  items.length === 0 ? null : (
    <div>
      <h3 className="text-sm font-bold text-white mb-3">{title}</h3>
      <ul className="flex flex-wrap gap-2">
        {items.map((item) => (
          <li key={item} className={`px-3 py-1.5 rounded-full text-sm ${tone}`}>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );

export const MemoryDetail: React.FC<MemoryDetailProps> = ({ location, onBack, onMap, onEdit, onShare, onDelete }) => {
  const { name, type, rating, dateVisited, dateEndVisited, companions, likes, dislikes, notes, photoUrls } = location;
  const dates = dateEndVisited
    ? `${formatVisitDate(dateVisited)} to ${formatVisitDate(dateEndVisited)}`
    : formatVisitDate(dateVisited);
  const isBare = !notes && !photoUrls?.length && likes.length === 0 && dislikes.length === 0;

  return (
    <article className="max-w-3xl mx-auto space-y-8">
      <Button variant="ghost" onClick={onBack}>
        <i className="fas fa-arrow-left" aria-hidden="true" /> All places
      </Button>

      <header className="space-y-4">
        <p className="text-sm font-bold text-[#00e054] capitalize">{type}</p>
        <h2 className="text-4xl md:text-5xl font-black text-white tracking-tight break-words">{name}</h2>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#9ab]">
          <StarRating rating={rating} showNumber size="md" />
          <span>{dates}</span>
          {companions && companions.length > 0 && <span className="capitalize">With {companions.join(', ')}</span>}
        </div>
        <div className="flex flex-wrap gap-2 pt-2">
          <Button variant="secondary" onClick={onEdit}>Edit</Button>
          <Button variant="secondary" onClick={onMap}>Map</Button>
          <Button variant="secondary" onClick={onShare}>Share</Button>
          <Button variant="ghost" onClick={onDelete} className="text-red-400">Delete</Button>
        </div>
      </header>

      {photoUrls && photoUrls.length > 0 && (
        <ul className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {photoUrls.map((url, i) => (
            <li key={url}>
              <a href={url} target="_blank" rel="noopener noreferrer">
                <img src={url} alt={`${name}, photo ${i + 1}`} loading="lazy" className="w-full aspect-square object-cover rounded-lg" />
              </a>
            </li>
          ))}
        </ul>
      )}

      {notes && <p className="text-[#def] text-lg leading-relaxed whitespace-pre-wrap break-words">{notes}</p>}
      <Tags title="Highs" items={likes} tone="bg-[#00e054]/10 text-[#00e054]" />
      <Tags title="Lows" items={dislikes} tone="bg-red-500/10 text-red-400" />
      {isBare && <p className="text-[#9ab]">Nothing written about {name} yet. Edit it to add notes, highs and lows.</p>}
    </article>
  );
};
