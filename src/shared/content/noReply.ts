// Ghosting: a rejection that missed by a wide margin gets no email at all
// (engine ghostedFor). The report card shows an empty inbox and one of these
// lines instead of the client's reply. {worker} is the first name sent (the
// lead on the team post). No line may hint at the trait: nobody said why.

export const NO_REPLY_LINES: readonly string[] = [
  'No reply. Your message was opened 14 times.',
  'No reply. The posting went back up an hour later.',
  'No reply. The recruiter has since changed jobs.',
  'No reply. Their out-of-office is also out of office.',
  'No reply. The calendar invite quietly deleted itself.',
  'No reply. Last seen: typing...',
  'No reply. They did view {worker}\'s profile. Twice. At 2am.',
  'No reply. The hiring manager liked the post about it, though.',
  'No reply. {worker} refreshed the inbox 61 times.',
  'No reply. Read receipts on, feelings off.',
];
