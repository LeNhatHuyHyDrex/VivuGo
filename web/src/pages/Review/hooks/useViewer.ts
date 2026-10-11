import { useEffect, useState } from "react";
import { observeFirebaseAuth } from "../../../services/firebase";
import { getProfile, type ProfileData } from "../../../services/profileService";

/** The signed-in backend user (null for guests). `ready` flips once the auth state is known. */
export function useViewer() {
  const [viewer, setViewer] = useState<ProfileData | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const stop = observeFirebaseAuth(
      (user) => {
        if (!user) {
          if (!cancelled) {
            setViewer(null);
            setReady(true);
          }
          return;
        }
        getProfile()
          .then((res) => !cancelled && setViewer(res.data.data))
          .catch(() => !cancelled && setViewer(null))
          .finally(() => !cancelled && setReady(true));
      },
      () => !cancelled && setReady(true),
    );
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  return { viewer, ready };
}
