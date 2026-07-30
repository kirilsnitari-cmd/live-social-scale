
insert into public.profiles (id, display_name, username, avatar_url, bio, city, interests, onboarding_completed, is_demo)
select dp.id, dp.display_name, 'demo_' || dp.sort, dp.avatar_url, dp.bio, 'Лимассол', dp.interests, true, true
from public.demo_personas dp
on conflict (id) do update set
  display_name = excluded.display_name,
  avatar_url = excluded.avatar_url,
  bio = excluded.bio,
  interests = excluded.interests,
  is_demo = true;
