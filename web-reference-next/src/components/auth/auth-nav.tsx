'use client';

import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { firebaseAuth } from '@/lib/firebase';

export default function AuthNav() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(
    () =>
      onAuthStateChanged(firebaseAuth, (nextUser) => {
        setUser(nextUser);
        setChecking(false);
      }),
    []
  );

  if (checking) {
    return <span className="h-9 w-24 animate-pulse rounded-lg bg-vivugo-neutral-100" />;
  }

  if (!user) {
    return (
      <>
        <Link href="/auth/login" className="btn-ghost text-sm">
          Đăng nhập
        </Link>
        <Link href="/auth/register" className="btn-primary px-4 py-2 text-sm">
          Đăng ký
        </Link>
      </>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <Link
        href="/notifications"
        className="hidden text-sm font-medium text-white hover:text-[#54e7d2] sm:block"
      >
        Thông báo
      </Link>
      <Link href="/account" className="hidden text-sm font-medium text-white hover:text-[#54e7d2] sm:block">
        Tài khoản
      </Link>
      <span className="hidden max-w-40 truncate text-sm text-white/80 lg:block">
        {user.displayName || user.email}
      </span>
      <button type="button" className="btn-ghost text-sm" onClick={() => signOut(firebaseAuth)}>
        Đăng xuất
      </button>
    </div>
  );
}
