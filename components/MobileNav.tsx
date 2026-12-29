import React from 'react';
import { NAV_ITEMS, type AppView } from './navigation';

interface MobileNavProps {
  currentView: AppView;
  onViewChange: (view: AppView) => void;
  onAdd: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({ currentView, onViewChange, onAdd }) => {
  const half = Math.ceil(NAV_ITEMS.length / 2);
  const tab = (item: (typeof NAV_ITEMS)[number]) => (
    <button
      key={item.id}
      type="button"
      data-testid={`mobile-nav-${item.id}`}
      aria-current={currentView === item.id ? 'page' : undefined}
      onClick={() => onViewChange(item.id)}
      className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-1 h-16 transition-colors ${
        currentView === item.id ? 'text-[#00e054]' : 'text-[#9ab]'
      }`}
    >
      <i className={`fas ${item.icon} text-lg`} aria-hidden="true" />
      <span className="text-xs font-bold">{item.label}</span>
    </button>
  );

  return (
    <nav
      aria-label="Main"
      className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-[#14181c]/95 backdrop-blur-lg border-t border-[#2c3440] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="flex items-center">
        {NAV_ITEMS.slice(0, half).map(tab)}
        <button
          type="button"
          onClick={onAdd}
          aria-label="Log a place"
          className="mx-1 w-12 h-12 shrink-0 rounded-full bg-[#00e054] text-[#14181c] flex items-center justify-center text-lg"
        >
          <i className="fas fa-plus" aria-hidden="true" />
        </button>
        {NAV_ITEMS.slice(half).map(tab)}
      </div>
    </nav>
  );
};
