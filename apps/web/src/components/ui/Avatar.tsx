import type { User } from '@supabase/supabase-js';
import { getAvatarPublicUrl } from '@life-os/core';
import { supabase } from '../../lib/supabase';

interface AvatarProps {
  user: Pick<User, 'email' | 'user_metadata'> | null | undefined;
  sizeClass: string;
  textSizeClass?: string;
}

const FALLBACK_COLOR = '#1e293b'; // slate-800, matches the app's pre-existing default avatar color

function initialFromEmail(email?: string): string {
  return (email?.trim()[0] ?? '?').toUpperCase();
}

/** Shared avatar renderer — real photo when the user uploaded one, else a colored-initial circle. */
export function Avatar({ user, sizeClass, textSizeClass = 'text-sm' }: AvatarProps) {
  const avatarPath = user?.user_metadata?.avatar_path as string | undefined;
  const avatarVersion = (user?.user_metadata?.avatar_version as number | undefined) ?? 0;
  const avatarColor = (user?.user_metadata?.avatar_color as string | undefined) ?? FALLBACK_COLOR;

  if (avatarPath) {
    const url = getAvatarPublicUrl(supabase, avatarPath);
    return (
      <img
        src={`${url}?v=${avatarVersion}`}
        alt="Ảnh đại diện"
        className={`${sizeClass} elev-1 rounded-full object-cover shrink-0 border border-black/5 dark:border-white/10`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} ${textSizeClass} elev-1 rounded-full text-white font-bold flex items-center justify-center shrink-0`}
      // The initial circle lifts on its own colour, and a top highlight keeps a
      // dark avatar from disappearing into a dark header.
      style={{
        backgroundImage: `linear-gradient(140deg, color-mix(in srgb, ${avatarColor} 82%, white), ${avatarColor})`,
        backgroundColor: avatarColor,
      }}
    >
      {initialFromEmail(user?.email)}
    </div>
  );
}
