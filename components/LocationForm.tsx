
import React, { useState, useEffect, useRef } from 'react';
import { LocationType, TravelLocation, CompanionType } from '../types';
import { COUNTRIES, US_STATES } from '../constants';
import { todayISO } from '../utils/dates';
import { Button } from './Button';
import { StarRating } from './StarRating';
import { analyzeLogImage } from '../services/geminiService';
import { uploadPhoto } from '../services/storageService';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from './Toast';

interface LocationFormProps {
  onAdd: (location: Omit<TravelLocation, 'id'>) => void;
  /** Details read from a photo, voice note or wishlist entry */
  prefilledData?: Partial<TravelLocation> | null;
  /** An existing memory to change instead of adding a new one */
  editing?: TravelLocation | null;
  onSignIn?: () => void;
  onCancel?: () => void;
}

/** Same limit as storage.rules */
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

const DRAFT_KEY = 'location_form_draft';

const TYPES: { type: LocationType; label: string; hint: string }[] = [
  { type: LocationType.COUNTRY, label: 'Country', hint: 'Find a country...' },
  { type: LocationType.STATE, label: 'State', hint: 'Find a US state...' },
  { type: LocationType.CITY, label: 'City', hint: 'Find a city, e.g. Lisbon' },
  { type: LocationType.LANDMARK, label: 'Landmark', hint: 'Find a landmark, e.g. Machu Picchu' },
];

export const LocationForm: React.FC<LocationFormProps> = ({ onAdd, prefilledData, editing, onSignIn, onCancel }) => {
  const start = editing ?? prefilledData;
  const [name, setName] = useState('');
  const [type, setType] = useState<LocationType>(LocationType.COUNTRY);
  const [rating, setRating] = useState(4);
  const [likeInput, setLikeInput] = useState('');
  const [likes, setLikes] = useState<string[]>([]);
  const [dislikeInput, setDislikeInput] = useState('');
  const [dislikes, setDislikes] = useState<string[]>([]);
  const [date, setDate] = useState(todayISO);
  const [endDate, setEndDate] = useState<string>('');
  const [companions, setCompanions] = useState<CompanionType[]>([]);
  const [notes, setNotes] = useState('');
  const [keptPhotos, setKeptPhotos] = useState<string[]>([]);
  const [isScanning, setIsScanning] = useState(false);

  useEffect(() => {
    if (!start) return;
    if (start.name) setName(start.name);
    if (start.type) setType(start.type);
    if (start.rating !== undefined) setRating(start.rating);
    if (start.dateVisited) setDate(start.dateVisited.slice(0, 10));
    setEndDate(start.dateEndVisited ?? '');
    setLikes(start.likes ?? []);
    setDislikes(start.dislikes ?? []);
    setCompanions(start.companions ?? []);
    setNotes(start.notes ?? '');
    setKeptPhotos(start.photoUrls ?? []);
  }, [start]);
  const [photos, setPhotos] = useState<File[]>([]);
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState(false);

  // A half-written entry survives leaving the page. Edits and prefilled entries are not drafts.
  useEffect(() => {
    if (start) return;
    const draftStr = localStorage.getItem(DRAFT_KEY);
    if (!draftStr) return;
    try {
      const draft = JSON.parse(draftStr);
      if (draft.name) setName(draft.name);
      if (draft.type) setType(draft.type);
      if (draft.rating) setRating(draft.rating);
      if (draft.likes) setLikes(draft.likes);
      if (draft.dislikes) setDislikes(draft.dislikes);
      if (draft.date) setDate(draft.date);
      if (draft.endDate) setEndDate(draft.endDate);
      if (draft.companions) setCompanions(draft.companions);
      if (draft.notes) setNotes(draft.notes);
    } catch (e) {
      console.error('Failed to parse form draft', e);
    }
  }, [start]);

  useEffect(() => {
    if (start) return;
    if (!name.trim() && likes.length === 0 && dislikes.length === 0 && companions.length === 0 && !notes) return;
    localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({ name, type, rating, likes, dislikes, date, endDate, companions, notes }),
    );
  }, [start, name, type, rating, likes, dislikes, date, endDate, companions, notes]);

  // Autocomplete state
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const { user } = useAuth();
  const { showToast } = useToast();

  useEffect(() => {
    const list = type === LocationType.STATE ? US_STATES : type === LocationType.COUNTRY ? COUNTRIES : [];
    // Nothing to suggest once a full name is in the box.
    if (name.trim().length > 0 && !list.some(item => item.toLowerCase() === name.trim().toLowerCase())) {
      const filtered = list.filter(item =>
        item.toLowerCase().includes(name.toLowerCase())
      ).slice(0, 8);
      setSuggestions(filtered);
      setShowSuggestions(filtered.length > 0 && document.activeElement === nameInputRef.current);
    } else {
      setSuggestions([]);
      setShowSuggestions(false);
    }
    setHighlightedIndex(-1);
  }, [name, type]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleScanPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsScanning(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        const base64 = (reader.result as string).split(',')[1];
        const extractedData = await analyzeLogImage(base64);
        if (extractedData.name) {
          setName(extractedData.name);
          showToast(`Detected: ${extractedData.name}`, 'success');
        }
        if (extractedData.dateVisited) setDate(extractedData.dateVisited);
        if (extractedData.likes) setLikes(prev => [...new Set([...prev, ...(extractedData.likes || [])])]);

        if (!extractedData.name) showToast('Could not read a place from that photo. Fill it in by hand.', 'info');

        if (user && !photos.some(p => p.name === file.name)) {
          setPhotos(prev => [...prev, file]);
          setPhotoPreviews(prev => [...prev, URL.createObjectURL(file)]);
        }
      } catch (err) {
        console.error(err);
        showToast('Scan failed. Try again.', 'error');
      } finally {
        setIsScanning(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (selectedFiles.length + photos.length + keptPhotos.length > 5) {
      showToast("Max 5 photos allowed", "info");
      return;
    }
    if (selectedFiles.some(file => file.size > MAX_PHOTO_BYTES)) {
      showToast("Each photo has to be under 5 MB", "info");
      return;
    }
    setPhotos(prev => [...prev, ...selectedFiles]);
    const newPreviews = (selectedFiles as File[]).map(file => URL.createObjectURL(file as Blob));
    setPhotoPreviews(prev => [...prev, ...newPreviews]);
  };

  const removePhoto = (index: number) => {
    setPhotos(prev => prev.filter((_, i) => i !== index));
    setPhotoPreviews(prev => prev.filter((_, i) => i !== index));
  };

  const handleAddLike = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && likeInput.trim()) {
      e.preventDefault();
      setLikes([...likes, likeInput.trim()]);
      setLikeInput('');
    }
  };

  const handleAddDislike = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && dislikeInput.trim()) {
      e.preventDefault();
      setDislikes([...dislikes, dislikeInput.trim()]);
      setDislikeInput('');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!showSuggestions) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev < suggestions.length - 1 ? prev + 1 : prev));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev > 0 ? prev - 1 : 0));
    } else if (e.key === 'Enter' && highlightedIndex >= 0) {
      e.preventDefault();
      selectSuggestion(suggestions[highlightedIndex]);
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
    }
  };

  const selectSuggestion = (val: string) => {
    setName(val);
    setShowSuggestions(false);
  };

  const removeLike = (index: number) => setLikes(likes.filter((_, i) => i !== index));
  const removeDislike = (index: number) => setDislikes(dislikes.filter((_, i) => i !== index));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (endDate && endDate < date) {
      showToast('The end date is before the start date.', 'error');
      return;
    }

    setIsUploading(true);
    let photoUrls: string[] = [];

    try {
      if (user && photos.length > 0) {
        showToast(`Uploading ${photos.length} photos...`, 'info');
        photoUrls = await Promise.all(photos.map(file => uploadPhoto(user.uid, file)));
      }

      const allPhotos = [...keptPhotos, ...photoUrls];
      // Text left in the box without pressing Enter still counts.
      const withPending = (list: string[], pending: string) =>
        pending.trim() ? [...list, pending.trim()] : list;
      onAdd({
        name: name.trim(),
        type,
        rating,
        likes: withPending(likes, likeInput),
        dislikes: withPending(dislikes, dislikeInput),
        dateVisited: date,
        dateEndVisited: endDate || undefined,
        companions: companions.length > 0 ? companions : undefined,
        photoUrls: allPhotos.length > 0 ? allPhotos : undefined,
        notes: notes.trim() || undefined,
        isVisited: true,
      });

      if (editing) return;
      if (!start) localStorage.removeItem(DRAFT_KEY);

      setName('');
      setLikes([]);
      setDislikes([]);
      setRating(4);
      setEndDate('');
      setCompanions([]);
      setNotes('');
      setKeptPhotos([]);
      setPhotos([]);
      setPhotoPreviews([]);
      setShowSuggestions(false);
    } catch (err) {
      console.error(err);
      showToast('Your photos did not upload, so nothing was saved. Try again, or remove them.', 'error');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} aria-label={editing ? `Edit ${editing.name}` : 'Log a place'} className="bg-[#1b2228] p-5 sm:p-8 rounded-xl border border-[#2c3440] shadow-2xl space-y-8 max-w-2xl mx-auto relative">
      <h2 className="text-2xl font-black text-white">{editing ? `Edit ${editing.name}` : 'Log a place'}</h2>
      <div className="flex justify-between items-center gap-3 bg-[#14181c] p-3 rounded-sm border border-[#2c3440]/50 mb-4">
        <div className="flex items-center gap-3">
          <i className="fas fa-magic text-[#00e054]"></i>
          <span className="text-xs text-[#9ab]">Have a ticket or photo? Jules can fill this in.</span>
        </div>
        <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleScanPhoto} />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => fileInputRef.current?.click()}
          isLoading={isScanning}
        >
          <i className="fas fa-camera mr-1"></i> Scan
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2 relative" ref={containerRef}>
          <label htmlFor="place-name" className="text-xs font-bold text-[#9ab] block">Place</label>
          <div className="relative group">
            <i className={`fas fa-search absolute left-3.5 top-1/2 -translate-y-1/2 text-xs transition-colors ${showSuggestions ? 'text-[#00e054]' : 'text-[#9ab]'}`}></i>
            <input
              id="place-name"
              ref={nameInputRef}
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={handleKeyDown}
              onFocus={() => name.trim().length > 0 && setShowSuggestions(suggestions.length > 0)}
              className="w-full bg-[#2c3440] pl-10 pr-4 py-2.5 rounded-sm border-none text-white text-sm outline-none focus:ring-1 focus:ring-[#456] transition-all placeholder:text-[#9ab]"
              placeholder={TYPES.find(option => option.type === type)?.hint}
              required
              autoComplete="off"
            />
            {showSuggestions && (
              <div className="absolute top-full left-0 right-0 mt-1.5 bg-[#1b2228] border border-[#456] rounded-sm shadow-[0_10px_40px_rgba(0,0,0,0.5)] z-50 overflow-hidden animate-in fade-in slide-in-from-top-1 duration-200">
                <div className="bg-[#2c3440] px-3 py-1.5 border-b border-[#456] flex justify-between items-center">
                  <span className="text-xs font-black text-[#9ab] uppercase tracking-widest">Suggestions</span>
                  <span className="text-xs font-black text-[#00e054] uppercase tracking-widest">{type}</span>
                </div>
                {suggestions.map((item, idx) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => selectSuggestion(item)}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    className={`w-full text-left px-4 py-2.5 text-xs font-bold transition-all flex items-center justify-between group ${idx === highlightedIndex ? 'bg-[#343d4b] text-[#00e054]' : 'text-[#def] hover:bg-[#202830]'
                      }`}
                  >
                    <div className="flex items-center gap-3">
                      <i className={`fas fa-location-dot text-xs ${idx === highlightedIndex ? 'opacity-100' : 'opacity-20'}`}></i>
                      <span>{item}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-bold text-[#9ab] block">Kind of place</span>
          <div className="grid grid-cols-4 bg-[#2c3440] p-0.5 rounded-sm">
            {TYPES.map(option => (
              <button
                key={option.type}
                type="button"
                aria-pressed={type === option.type}
                onClick={() => setType(option.type)}
                className={`py-2 rounded-sm text-xs font-bold transition-colors ${type === option.type ? 'bg-[#00e054] text-[#14181c]' : 'text-[#9ab] hover:text-white'}`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <label htmlFor="place-rating" className="text-xs font-bold text-[#9ab]">Your rating</label>
          <StarRating rating={rating} showNumber size="md" />
        </div>
        <input
          id="place-rating"
          type="range" min="0" max="5" step="0.5"
          value={rating}
          onChange={(e) => setRating(parseFloat(e.target.value))}
          className="w-full h-1 bg-[#2c3440] rounded-lg appearance-none cursor-pointer accent-[#00e054]"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="space-y-3">
          <label htmlFor="place-highs" className="text-xs font-bold text-[#00e054] block">Highs</label>
          <input
            id="place-highs" type="text" value={likeInput}
            onChange={(e) => setLikeInput(e.target.value)}
            onKeyDown={handleAddLike}
            className="w-full bg-[#2c3440] px-4 py-2 rounded-sm text-sm text-white outline-none border-none focus:ring-1 focus:ring-[#00e054]/30"
            placeholder="Add a high..."
          />
          <div className="flex flex-wrap gap-2">
            {likes.map((item, idx) => (
              <span key={idx} className="bg-[#00e054]/10 text-[#00e054] px-2 py-0.5 rounded-sm text-xs font-black uppercase tracking-tighter flex items-center gap-1.5 border border-[#00e054]/20">
                {item}
                <button type="button" onClick={() => removeLike(idx)} className="hover:text-white opacity-50"><i className="fas fa-times"></i></button>
              </span>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <label htmlFor="place-lows" className="text-xs font-bold text-red-400 block">Lows</label>
          <input
            id="place-lows" type="text" value={dislikeInput}
            onChange={(e) => setDislikeInput(e.target.value)}
            onKeyDown={handleAddDislike}
            className="w-full bg-[#2c3440] px-4 py-2 rounded-sm text-sm text-white outline-none border-none focus:ring-1 focus:ring-red-500/30"
            placeholder="Add a low..."
          />
          <div className="flex flex-wrap gap-2">
            {dislikes.map((item, idx) => (
              <span key={idx} className="bg-red-500/10 text-red-500 px-2 py-0.5 rounded-sm text-xs font-black uppercase tracking-tighter flex items-center gap-1.5 border border-red-500/20">
                {item}
                <button type="button" onClick={() => removeDislike(idx)} className="hover:text-white opacity-50"><i className="fas fa-times"></i></button>
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-6 pt-6 border-t border-[#2c3440]">
        {/* Date Range */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="place-start" className="text-xs font-bold text-[#9ab] block mb-2">First day</label>
            <input
              id="place-start" type="date" value={date} required
              onChange={(e) => setDate(e.target.value)}
              className="w-full bg-[#2c3440] px-3 py-2 rounded-sm text-sm text-white outline-none"
            />
          </div>
          <div>
            <label htmlFor="place-end" className="text-xs font-bold text-[#9ab] block mb-2">Last day (optional)</label>
            <input
              id="place-end" type="date" value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              min={date}
              className="w-full bg-[#2c3440] px-3 py-2 rounded-sm text-sm text-white outline-none"
            />
          </div>
        </div>

        {/* Companion Tags */}
        <div>
          <span className="text-xs font-bold text-[#9ab] block mb-2">Who did you travel with?</span>
          <div className="flex flex-wrap gap-2">
            {(['solo', 'partner', 'family', 'friends', 'group'] as CompanionType[]).map(comp => (
              <button
                key={comp}
                type="button"
                onClick={() => {
                  if (companions.includes(comp)) {
                    setCompanions(companions.filter(c => c !== comp));
                  } else {
                    setCompanions([...companions, comp]);
                  }
                }}
                className={`px-3 py-1.5 rounded-sm text-xs font-bold uppercase transition-all ${companions.includes(comp)
                  ? 'bg-[#00e054] text-[#14181c]'
                  : 'bg-[#2c3440] text-[#9ab] hover:bg-[#3c4450]'
                  }`}
              >
                <i className={`fas ${comp === 'solo' ? 'fa-user' : comp === 'partner' ? 'fa-heart' : comp === 'family' ? 'fa-users' : comp === 'friends' ? 'fa-user-group' : 'fa-people-group'} mr-1.5`}></i>
                {comp}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div>
        <label htmlFor="place-notes" className="text-xs font-bold text-[#9ab] block mb-2">Notes</label>
        <textarea
          id="place-notes"
          rows={4}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full bg-[#2c3440] px-4 py-3 rounded-sm text-sm text-white outline-none focus:ring-1 focus:ring-[#00e054]"
          placeholder="What do you want to remember?"
        />
      </div>

      {user ? (
      <div className="space-y-4">
        <div className="flex justify-between items-center">
          <span className="text-xs font-bold text-[#9ab]">Photos</span>
          <span className="text-xs text-[#9ab]">{keptPhotos.length + photos.length} of 5</span>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
          {keptPhotos.map((url) => (
            <div key={url} className="aspect-square bg-[#14181c] rounded-lg border border-[#2c3440] relative overflow-hidden">
              <img src={url} alt="" className="w-full h-full object-cover" />
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => setKeptPhotos(prev => prev.filter(kept => kept !== url))}
                className="absolute top-1 right-1 w-8 h-8 bg-red-600 text-white rounded-full"
              >
                <i className="fas fa-times text-xs" aria-hidden="true"></i>
              </button>
            </div>
          ))}
          {photoPreviews.map((preview, idx) => (
            <div key={idx} className="aspect-square bg-[#14181c] rounded-lg border border-[#2c3440] relative group overflow-hidden">
              <img src={preview} alt="Preview" className="w-full h-full object-cover transition-transform group-hover:scale-110" />
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => removePhoto(idx)}
                className="absolute top-1 right-1 w-8 h-8 bg-red-600 text-white rounded-full"
              >
                <i className="fas fa-times text-xs"></i>
              </button>
            </div>
          ))}

          {keptPhotos.length + photos.length < 5 && (
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="aspect-square bg-[#2c3440]/30 border-2 border-dashed border-[#2c3440] rounded-lg flex flex-col items-center justify-center gap-1 hover:border-[#40bcf4]/50 hover:bg-[#40bcf4]/5 transition-all group"
            >
              <i className="fas fa-plus text-[#9ab] group-hover:text-[#40bcf4]"></i>
              <span className="text-xs font-bold text-[#9ab] group-hover:text-[#40bcf4]">Add Photo</span>
            </button>
          )}
        </div>
        <input
          type="file"
          ref={photoInputRef}
          className="hidden"
          accept="image/*"
          multiple
          onChange={handlePhotoSelect}
        />
      </div>
      ) : (
        <p className="text-sm text-[#9ab]">
          This place is saved in this browser.{' '}
          <button type="button" onClick={onSignIn} className="text-[#40bcf4] underline">Sign in</button>{' '}
          to add photos and keep it on every device.
        </p>
      )}

      <div className="flex items-center justify-end gap-3 pt-6 border-t border-[#2c3440]">
        {onCancel && (
          <Button type="button" variant="ghost" className="py-3" onClick={onCancel}>Cancel</Button>
        )}
        <Button type="submit" variant="primary" className="px-8 py-3" isLoading={isUploading}>
          {editing ? 'Save changes' : 'Save this place'}
        </Button>
      </div>
    </form>
  );
};
