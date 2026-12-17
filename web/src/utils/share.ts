import { toast } from "react-toastify";

/** Native share sheet where there is one, otherwise copy the current page link. */
export async function shareLink(title: string) {
  const url = window.location.href;
  try {
    if (navigator.share) {
      await navigator.share({ title, url });
      return;
    }
    await navigator.clipboard.writeText(url);
    toast.success("Đã sao chép liên kết.");
  } catch (error) {
    if ((error as Error).name !== "AbortError") toast.error("Không chia sẻ được liên kết.");
  }
}
