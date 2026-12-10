// Supabase connection. Both values are meant to be public: the database's
// Row Level Security rules decide what this key is allowed to do.
// Never put the secret / service_role key here.
export const SUPABASE_URL = 'https://cfcvporcqksnltnstqtu.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_F2Cc00wcvSVgiRlGY8n9UQ_Lvpt_cl4';

// SHA-256 hash of the admin passcode that unlocks the data-editing tabs.
// Change it by generating a new hash:
//   in the browser console, run
//     await (await import('/js/auth.js')).sha256Hex('yourNewPasscode')
//   and paste the result below. The passcode itself is never stored here.
export const ADMIN_PASSCODE_HASH = '683d098205b11550f2d71016c82c4377a96c9f808e132f83f15ba9bd058c7b20';
