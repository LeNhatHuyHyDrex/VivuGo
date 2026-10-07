'use client';

import { FirebaseError } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import Button from '@/components/ui/button';
import Input from '@/components/ui/input';
import { apiClient } from '@/lib/api-client';
import { firebaseAuth } from '@/lib/firebase';

type AuthMode = 'login' | 'register';

const AUTH_MESSAGES: Record<string, string> = {
  'auth/email-already-in-use': 'Email này đã được đăng ký.',
  'auth/invalid-credential': 'Email hoặc mật khẩu không đúng.',
  'auth/invalid-email': 'Địa chỉ email không hợp lệ.',
  'auth/too-many-requests': 'Bạn thử quá nhiều lần. Vui lòng đợi một lát rồi thử lại.',
  'auth/weak-password': 'Mật khẩu cần có ít nhất 6 ký tự.',
};

export default function AuthForm({ mode }: { mode: AuthMode }) {
  const isRegister = mode === 'register';
  const router = useRouter();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

    if (isRegister && password !== confirmPassword) {
      setError('Mật khẩu xác nhận chưa khớp.');
      return;
    }

    setSubmitting(true);
    try {
      if (isRegister) {
        const credential = await createUserWithEmailAndPassword(
          firebaseAuth,
          email.trim(),
          password
        );
        const name = displayName.trim();
        if (name) {
          await updateProfile(credential.user, { displayName: name });
          await credential.user.getIdToken(true);
        }
      } else {
        await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
      }

      await apiClient.post('/auth/session');
      router.replace('/');
      router.refresh();
    } catch (caught) {
      if (caught instanceof FirebaseError) {
        setError(AUTH_MESSAGES[caught.code] ?? 'Không thể xác thực. Vui lòng thử lại.');
      } else {
        setError('Không thể kết nối máy chủ VivuGo. Hãy kiểm tra backend đang chạy.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="section-container py-12 sm:py-20">
      <div className="mx-auto max-w-md rounded-2xl border border-vivugo-neutral-200 bg-white p-6 shadow-md sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-[0.15em] text-vivugo-purple-600">
          Tài khoản VivuGo
        </p>
        <h1 className="mt-2 text-3xl font-bold text-vivugo-neutral-900">
          {isRegister ? 'Tạo tài khoản' : 'Chào mừng trở lại'}
        </h1>
        <p className="mt-2 text-sm text-vivugo-neutral-500">
          {isRegister
            ? 'Đăng ký để lưu lịch trình, chuyến đi và booking của bạn.'
            : 'Đăng nhập để tiếp tục hành trình của bạn.'}
        </p>

        <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
          {isRegister && (
            <Input
              id="display-name"
              label="Họ và tên"
              autoComplete="name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              required
            />
          )}
          <Input
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          <Input
            id="password"
            label="Mật khẩu"
            type="password"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            minLength={6}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          {isRegister && (
            <Input
              id="confirm-password"
              label="Xác nhận mật khẩu"
              type="password"
              autoComplete="new-password"
              minLength={6}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
            />
          )}

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-vivugo-red-100 bg-vivugo-red-50 px-4 py-3 text-sm text-vivugo-red-700"
            >
              {error}
            </p>
          )}

          <Button type="submit" className="w-full" isLoading={submitting}>
            {isRegister ? 'Đăng ký' : 'Đăng nhập'}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-vivugo-neutral-500">
          {isRegister ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}{' '}
          <Link
            href={isRegister ? '/auth/login' : '/auth/register'}
            className="font-semibold text-vivugo-teal-700 hover:text-vivugo-teal-800"
          >
            {isRegister ? 'Đăng nhập' : 'Đăng ký ngay'}
          </Link>
        </p>
      </div>
    </section>
  );
}
