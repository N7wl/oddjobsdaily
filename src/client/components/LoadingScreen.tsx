import { ClockFace } from './PunchClock';

type LoadingScreenProps = {
  /** null while loading; a message once loading has failed. */
  error: string | null;
  onRetry: () => void;
};

export const LoadingScreen = ({ error, onRetry }: LoadingScreenProps) => (
  <main className="screen office flex items-center justify-center p-4">
    <div
      className="paper flex w-full max-w-[300px] flex-col items-center gap-3 rounded-[4px] px-5 py-6 text-center"
      role={error === null ? 'status' : 'alert'}
    >
      <ClockFace hour={0} size={84} sweeping={error === null} />
      {error === null ? (
        <>
          <h1 className="m-0 font-sign text-[22px] leading-[26px] font-bold">
            Opening the office...
          </h1>
          <p className="m-0 text-[13px] leading-[18px] text-ink-soft">
            Pinning up today&apos;s job posts.
          </p>
        </>
      ) : (
        <>
          <h1 className="m-0 font-sign text-[22px] leading-[26px] font-bold">
            The office is not answering
          </h1>
          <p className="m-0 text-[13px] leading-[18px] text-ink-soft">
            {error}
          </p>
          <button type="button" className="btn-primary" onClick={onRetry}>
            Try again
          </button>
        </>
      )}
    </div>
  </main>
);
