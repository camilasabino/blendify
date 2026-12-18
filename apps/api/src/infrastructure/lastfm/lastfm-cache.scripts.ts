// KEYS[2..4] are the expiry index, the size of each entry and their total.
// Evicted entries are deleted by name, which needs a single Redis node.
const FORGET = `
local function forget(key)
  local size = redis.call('HGET', KEYS[3], key)
  if size then
    redis.call('DECRBY', KEYS[4], size)
    redis.call('HDEL', KEYS[3], key)
  end
  redis.call('ZREM', KEYS[2], key)
end
`;

/** Resolves `{stored, evicted}`. */
export const LASTFM_CACHE_WRITE_SCRIPT = `${FORGET}
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
local ttl = tonumber(ARGV[2])
local size = tonumber(ARGV[3])
local budget = tonumber(ARGV[4])
forget(KEYS[1])
for _, key in ipairs(redis.call('ZRANGEBYSCORE', KEYS[2], '-inf', now, 'LIMIT', 0, ARGV[5])) do
  forget(key)
end
if size > budget then
  redis.call('DEL', KEYS[1])
  return {0, 0}
end
local evicted = 0
while tonumber(redis.call('GET', KEYS[4]) or '0') + size > budget do
  local soonest = redis.call('ZRANGE', KEYS[2], 0, 0)[1]
  if not soonest then
    redis.call('SET', KEYS[4], 0)
    break
  end
  forget(soonest)
  evicted = evicted + redis.call('DEL', soonest)
end
redis.call('SET', KEYS[1], ARGV[1], 'PX', ttl)
redis.call('ZADD', KEYS[2], now + ttl, KEYS[1])
redis.call('HSET', KEYS[3], KEYS[1], size)
redis.call('INCRBY', KEYS[4], size)
for index = 2, 4 do
  if redis.call('PTTL', KEYS[index]) < ttl then
    redis.call('PEXPIRE', KEYS[index], ttl)
  end
end
return {1, evicted}
`;

/** Deletes one entry and its accounting. */
export const LASTFM_CACHE_REMOVE_SCRIPT = `${FORGET}
forget(KEYS[1])
return redis.call('UNLINK', KEYS[1])
`;
