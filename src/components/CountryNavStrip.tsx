import React, { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Globe2, Search, SlidersHorizontal, X } from 'lucide-react';
import { ALL_COUNTRIES, CONTINENTS, COUNTRY_BY_CODE } from '../data/countries';
import type { Continent, CountryInfo } from '../types/aurix';

interface CountryNavStripProps {
  selectedCountryCode: string | null;
  recentCountries: string[];
  onlineCounts: Record<string, number>;
  onSelectCountry: (code: string) => void;
  onOpenWorldwide: () => void;
}

export const CountryNavStrip: React.FC<CountryNavStripProps> = ({
  selectedCountryCode,
  recentCountries,
  onlineCounts,
  onSelectCountry,
  onOpenWorldwide,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [continentFilter, setContinentFilter] = useState<'All' | Continent>('All');
  const [sortBy, setSortBy] = useState<'online' | 'az' | 'za'>('online');

  const orderedStripCountries = useMemo(() => {
    const recentSet = new Set(recentCountries);
    const recentList = recentCountries
      .map((code) => COUNTRY_BY_CODE[code])
      .filter(Boolean) as CountryInfo[];

    const rest = ALL_COUNTRIES.filter((c) => !recentSet.has(c.code)).sort((a, b) => {
      const ca = onlineCounts[a.code] || 0;
      const cb = onlineCounts[b.code] || 0;
      if (cb !== ca) return cb - ca;
      return a.name.localeCompare(b.name);
    });

    return [...recentList, ...rest];
  }, [recentCountries, onlineCounts]);

  const filteredDirectory = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = ALL_COUNTRIES.filter((c) => {
      if (continentFilter !== 'All' && c.continent !== continentFilter) return false;
      if (q) {
        return (
          c.name.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q) ||
          c.continent.toLowerCase().includes(q) ||
          c.primaryLanguage.toLowerCase().includes(q)
        );
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sortBy === 'online') {
        const diff = (onlineCounts[b.code] || 0) - (onlineCounts[a.code] || 0);
        if (diff !== 0) return diff;
      }
      if (sortBy === 'za') return b.name.localeCompare(a.name);
      return a.name.localeCompare(b.name);
    });
    return list;
  }, [search, continentFilter, sortBy, onlineCounts]);

  const totalOnlineWorldwide = useMemo(
    () => Object.values(onlineCounts).reduce((acc, n) => acc + n, 0),
    [onlineCounts]
  );

  const scrollStrip = (dir: number) => {
    scrollRef.current?.scrollBy({ left: dir * 320, behavior: 'smooth' });
  };

  return (
    <>
      <div className="border-b border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0B111C] px-3 sm:px-5 py-2.5">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onOpenWorldwide}
              className="flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:underline whitespace-nowrap shrink-0"
            >
              <Globe2 className="w-3.5 h-3.5" />
              <span>Worldwide · 195 Countries</span>
            </button>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-num truncate">
              {totalOnlineWorldwide} discoverable online
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <span className="hidden sm:inline">Search 195 Countries</span>
              <span className="sm:hidden">195</span>
            </button>
            <button
              type="button"
              onClick={() => scrollStrip(-1)}
              aria-label="Scroll countries left"
              className="hidden md:flex w-8 h-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollStrip(1)}
              aria-label="Scroll countries right"
              className="hidden md:flex w-8 h-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Instagram Stories/Notes-style Horizontal Scrollable 195-Country Strip */}
        <div
          ref={scrollRef}
          className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1"
        >
          {orderedStripCountries.map((country) => {
            const count = onlineCounts[country.code] || 0;
            const isSelected = selectedCountryCode === country.code;
            const isRecent = recentCountries.includes(country.code);
            return (
              <button
                key={country.code}
                type="button"
                onClick={() => onSelectCountry(country.code)}
                title={`${country.name} (${country.continent}) — ${count} online`}
                className="group flex flex-col items-center gap-1 shrink-0 w-[64px] focus:outline-none"
              >
                <div
                  className={`relative w-12 h-12 rounded-2xl flex items-center justify-center text-2xl transition-transform duration-150 group-hover:scale-105 ${
                    isSelected
                      ? 'ring-2 ring-red-600 ring-offset-2 ring-offset-white dark:ring-offset-[#0B111C] bg-red-50 dark:bg-red-950/60'
                      : isRecent
                      ? 'ring-1 ring-teal-500/50 bg-slate-100 dark:bg-slate-900'
                      : 'bg-slate-100 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800'
                  }`}
                >
                  <span role="img" aria-label={country.name}>
                    {country.flag}
                  </span>
                  {count > 0 && (
                    <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-md bg-teal-600 text-white text-[10px] font-mono-num font-semibold leading-none shadow-sm">
                      {count}
                    </span>
                  )}
                </div>
                <span
                  className={`text-[11px] w-full text-center truncate ${
                    isSelected
                      ? 'font-semibold text-red-600 dark:text-red-400'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {country.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Full 195-Country Directory Modal */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[88vh] bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold">
                  All 195 Countries Directory
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Filter by continent, search by country or language, and jump directly to live discovery & public rooms.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3 bg-slate-50/70 dark:bg-slate-900/40">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search any of 195 countries, ISO code, or language..."
                    autoFocus
                    className="w-full h-10 pl-10 pr-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <SlidersHorizontal className="w-4 h-4 text-slate-400 shrink-0" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium"
                  >
                    <option value="online">Sort: Most Online</option>
                    <option value="az">Sort: A – Z</option>
                    <option value="za">Sort: Z – A</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(['All', ...CONTINENTS] as const).map((cont) => (
                  <button
                    key={cont}
                    type="button"
                    onClick={() => setContinentFilter(cont)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                      continentFilter === cont
                        ? 'bg-red-600 text-white'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {cont}
                  </button>
                ))}
              </div>
            </div>

            {recentCountries.length > 0 && !search && continentFilter === 'All' && (
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto no-scrollbar">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  Recently Selected:
                </span>
                {recentCountries.map((code) => {
                  const c = COUNTRY_BY_CODE[code];
                  if (!c) return null;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        onSelectCountry(c.code);
                        setDrawerOpen(false);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-red-600 hover:text-white text-xs font-medium whitespace-nowrap transition-colors"
                    >
                      {c.flag} {c.name}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex-1 overflow-y-auto aurix-scroll p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {filteredDirectory.map((c) => {
                const count = onlineCounts[c.code] || 0;
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => {
                      onSelectCountry(c.code);
                      setDrawerOpen(false);
                    }}
                    className={`flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition-colors ${
                      selectedCountryCode === c.code
                        ? 'border-red-600 bg-red-50/70 dark:bg-red-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:border-red-500/50 bg-white dark:bg-slate-900/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-2xl shrink-0">{c.flag}</span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">{c.name}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {c.continent} · {c.primaryLanguage}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-num text-xs font-semibold text-teal-600 dark:text-teal-400">
                        {count}
                      </div>
                      <div className="text-[10px] text-slate-400">online</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
