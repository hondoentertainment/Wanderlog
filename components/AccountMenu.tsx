import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import type { AppView } from './navigation';

interface AccountMenuProps {
  onNavigate: (view: AppView) => void;
  onSignIn: () => void;
}

const ITEM = 'w-full text-left px-4 py-3 text-sm font-medium text-[#def] hover:bg-[#2c3440]';

export const AccountMenu: React.FC<AccountMenuProps> = ({ onNavigate, onSignIn }) => {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const go = (view: AppView) => {
    onNavigate(view);
    setOpen(false);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-10 h-10 rounded-full border-2 border-[#2c3440] hover:border-[#00e054] transition-all overflow-hidden shrink-0"
        aria-label="Account menu"
        aria-expanded={open}
      >
        {user?.photoURL ? (
          <img src={user.photoURL} alt="" className="w-full h-full object-cover" />
        ) : (
          <i className="fas fa-user text-[#9ab]" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 top-full mt-2 w-60 bg-[#1b2228] border border-[#2c3440] rounded-lg shadow-xl z-[100] py-1 animate-in fade-in slide-in-from-top-1 duration-150"
          role="menu"
        >
          <button
            type="button"
            role="menuitem"
            className={ITEM}
            onClick={() => go('profile')}
          >
            <i className="fas fa-user w-5 mr-2 text-[#9ab]" aria-hidden="true" />
            Profile and settings
          </button>
          <button
            type="button"
            role="menuitem"
            className={ITEM}
            onClick={() => go('discovery')}
          >
            <i className="fas fa-compass w-5 mr-2 text-[#9ab]" aria-hidden="true" />
            Explore public trips
          </button>
          <button
            type="button"
            role="menuitem"
            className={ITEM}
            onClick={() => go('friends')}
          >
            <i className="fas fa-user-friends w-5 mr-2 text-[#9ab]" aria-hidden="true" />
            Friends
          </button>
          <hr className="border-[#2c3440] my-1" />
          <button
            type="button"
            role="menuitem"
            className={ITEM}
            onClick={() => {
              setOpen(false);
              if (user) void logout();
              else onSignIn();
            }}
          >
            <i className={`fas ${user ? 'fa-sign-out-alt' : 'fa-sign-in-alt'} w-5 mr-2 text-[#9ab]`} aria-hidden="true" />
            {user ? 'Sign out' : 'Sign in or join'}
          </button>
        </div>
      )}
    </div>
  );
};
