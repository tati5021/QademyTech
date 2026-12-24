import Link from 'next/link';
import { JoinTeam } from '@/components/business/join-team';
import { getTeamInvite } from '@/lib/learning';

/** The link is a secret, so it isn't passed on to other sites or indexed. */
export const metadata = { title: 'Your invitation', robots: { index: false }, referrer: 'no-referrer' };

const button = 'inline-flex h-11 items-center justify-center rounded-md bg-primary px-6 text-button text-on-primary hover:bg-primary-hover';
const quiet = 'inline-flex h-11 items-center justify-center rounded-md border border-border-strong px-6 text-button text-text hover:bg-bg-muted';

/** An invitation opened from its email (FR-PAY-012). Opening the page joins nothing: mail scanners follow links too. */
export default async function JoinTeamPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await getTeamInvite(token);
  const next = `?next=${encodeURIComponent(`/business/join/${token}`)}`;
  if (invite === 'missing' || invite === 'unavailable')
    return (
      <section className="mx-auto max-w-2xl px-4 py-12 md:px-6">
        <h1 className="font-display text-h1">{invite === 'missing' ? 'This invitation doesn’t work' : 'We couldn’t open your invitation'}</h1>
        <p className="mt-3 text-body-lg text-text-secondary">
          {invite === 'missing' ? 'Check that you have the whole link. If it was sent more than once, use the newest email. It may also have been taken back: ask the person who invited you.' : 'Please try again in a moment.'}
        </p>
      </section>
    );

  const { company, courses, from } = invite;
  return (
    <section className="mx-auto max-w-2xl px-4 py-12 md:px-6">
      <h1 className="font-display text-h1 break-words">{invite.mine ? `You are in ${company}’s team` : invite.state === 'joined' ? 'This invitation has been used already' : `Learn with ${company}`}</h1>
      {invite.state === 'joined' && !invite.mine ? (
        <p className="mt-3 text-body-lg text-text-secondary">Each invitation is for one person. If you used it, log in with the account you used then.</p>
      ) : (
        <>
          <p className="mt-3 text-body-lg break-words">{invite.mine ? 'Your courses are in My learning.' : `${from} has invited you. These courses are paid for:`}</p>
          <ul className="mt-4 grid gap-2 rounded-lg border border-border bg-bg-subtle p-5">
            {courses.map((c) => (
              <li key={c.slug} className="text-body font-semibold">
                {c.title}
              </li>
            ))}
            {courses.length === 0 && <li className="text-body">No course at the moment. They can still give you some.</li>}
          </ul>
          {!invite.mine && (
            <div className="mt-6 text-body">
              <h2 className="font-display text-h4">What {company} sees</h2>
              <ul className="mt-2 list-disc pl-5">
                <li>your name;</li>
                <li>for the courses it gives you, when you start and finish them and how far you are;</li>
                <li>if you have one of them already, that you do, so it can give the seat to someone else.</li>
              </ul>
              <p className="mt-2">It doesn’t see your answers, notes or anything else you do on Qademy. You can leave at any time and keep the courses you have started.</p>
            </div>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            {invite.mine ? (
              <Link href="/my-learning" className={button}>
                Go to My learning
              </Link>
            ) : invite.signedIn ? (
              <JoinTeam token={token} />
            ) : (
              <>
                <Link href={`/signup${next}`} className={button}>
                  Create a free account
                </Link>
                <Link href={`/login${next}`} className={quiet}>
                  Log in
                </Link>
              </>
            )}
          </div>
          {!invite.signedIn && <p className="mt-4 text-body-sm text-text-secondary">You can use any email address for your account. You come back here afterwards to join.</p>}
        </>
      )}
    </section>
  );
}
