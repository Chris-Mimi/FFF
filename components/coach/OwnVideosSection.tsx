'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { authFetch } from '@/lib/auth-fetch';

interface VideoRow {
  name: string;
  url: string;
  time?: string;
  note?: string;
  replaced?: { title: string; url: string; own: boolean };
}

interface VideoGroup {
  title: string;
  posted?: string;
  url?: string;
  rows: VideoRow[];
}

interface OwnVideos {
  showcase: VideoGroup[];
  securityCam: VideoGroup[];
}

interface OwnVideosSectionProps {
  collapsed: boolean;
  onToggle: () => void;
  onOpenVideo: (videoUrl: string, name: string) => void;
}

const COLLECTIONS: { key: keyof OwnVideos; label: string }[] = [
  { key: 'showcase', label: 'Showcase videos' },
  { key: 'securityCam', label: 'Security-cam clips' },
];

const OWN_LINK = 'text-left text-teal-700 hover:underline break-all';
const ROW_GRID = 'sm:grid sm:grid-cols-[34%_30%_1fr] sm:gap-x-3 px-2';

export default function OwnVideosSection({ collapsed, onToggle, onOpenVideo }: OwnVideosSectionProps) {
  const [videos, setVideos] = useState<OwnVideos | null>(null);
  const [failed, setFailed] = useState(false);
  const [openCollections, setOpenCollections] = useState<Record<string, boolean>>({});

  // Load the list the first time the section is opened
  useEffect(() => {
    if (collapsed || videos) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await authFetch('/api/coach/own-videos');
        if (!res.ok) throw new Error(`Status ${res.status}`);
        const data: OwnVideos = await res.json();
        if (!cancelled) {
          setVideos(data);
          setFailed(false);
        }
      } catch (error) {
        console.error('Failed to load own videos:', error);
        if (!cancelled) setFailed(true);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [collapsed, videos]);

  return (
    <div className='border rounded-lg bg-gray-200'>
      <div className='flex items-center justify-between p-2 sm:p-3 hover:bg-gray-50 rounded-t-lg'>
        <button onClick={onToggle} className='flex items-center gap-1 sm:gap-2 flex-1 text-gray-800'>
          {collapsed ? <ChevronRight size={18} className='sm:w-5 sm:h-5' /> : <ChevronDown size={18} className='sm:w-5 sm:h-5' />}
          <h4 className='font-semibold text-gray-800 text-sm sm:text-base'>My Videos</h4>
        </button>
      </div>

      {!collapsed && (
        <div className='px-2 sm:px-4 pb-3 space-y-2'>
          {!videos && (
            <p className='text-xs sm:text-sm text-gray-700'>
              {failed ? 'The videos could not be loaded. Close and reopen this section to try again.' : 'Loading videos...'}
            </p>
          )}

          {videos && (
            <p className='text-xs text-gray-700'>
              <span className='text-teal-700 font-semibold'>My YouTube links</span>
              {' · '}
              <span className='text-orange-700 font-semibold'>[start time]</span>
              {' · '}
              <span className='text-purple-700 font-semibold'>videos from other channels</span>
            </p>
          )}

          {videos && COLLECTIONS.map(({ key, label }) => {
            const groups = videos[key];
            const isOpen = !!openCollections[key];
            return (
              <div key={key} className='bg-white rounded border border-gray-300'>
                <button
                  onClick={() => setOpenCollections(prev => ({ ...prev, [key]: !prev[key] }))}
                  className='w-full flex items-center gap-1 sm:gap-2 p-2 text-gray-800 hover:bg-gray-50 rounded'
                >
                  {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  <h5 className='font-semibold text-sm'>
                    {label} ({groups.reduce((sum, group) => sum + group.rows.length, 0)})
                  </h5>
                </button>

                {isOpen && (
                  <div className='px-2 pb-3 space-y-4 text-xs text-gray-900'>
                    {groups.map(group => (
                      <div key={group.title}>
                        <h6 className='font-bold text-sm'>{group.title}</h6>
                        {group.url && (
                          <p className='text-gray-700 mb-1'>
                            Posted: {group.posted}. Full video:{' '}
                            <button onClick={() => onOpenVideo(group.url!, group.title)} className={OWN_LINK}>
                              {group.url}
                            </button>
                          </p>
                        )}
                        <div className={`hidden ${ROW_GRID} py-1 bg-gray-100 font-semibold border-b border-gray-300`}>
                          <span>Name in the app</span>
                          <span>My video</span>
                          <span>External Tutorial clips</span>
                        </div>
                        {group.rows.map(row => (
                          <div key={`${row.name}-${row.url}`} className={`${ROW_GRID} py-1 border-b border-gray-200`}>
                            <div className='font-semibold'>{row.name}</div>
                            <div>
                              <button onClick={() => onOpenVideo(row.url, row.name)} className={OWN_LINK}>
                                {row.url}
                              </button>
                              {row.time && <span className='text-orange-700 font-semibold whitespace-nowrap'> [{row.time}]</span>}
                              {row.note && <span className='text-gray-600'> {row.note}</span>}
                            </div>
                            <div className={row.replaced ? '' : 'hidden sm:block'}>
                              {row.replaced ? (
                                <>
                                  <span className='sm:hidden text-gray-600'>External Tutorial clips: </span>
                                  <button
                                    onClick={() => onOpenVideo(row.replaced!.url, row.replaced!.title)}
                                    className={`text-left hover:underline ${row.replaced.own ? 'text-teal-700' : 'text-purple-700'}`}
                                  >
                                    {row.replaced.title}
                                  </button>
                                </>
                              ) : '–'}
                            </div>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
