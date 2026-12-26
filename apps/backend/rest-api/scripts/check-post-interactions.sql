-- 只读核对历史赞、踩、收藏数。空结果表示统计与明细一致。
SELECT p.id, p.likeCount, COALESCE(v.likes, 0) AS actualLikes,
       p.dislikeCount, COALESCE(v.dislikes, 0) AS actualDislikes,
       p.favoriteCount, COALESCE(f.favorites, 0) AS actualFavorites
FROM Posts AS p
LEFT JOIN (
  SELECT postId, SUM(value = 1) AS likes, SUM(value = -1) AS dislikes
  FROM PostVotes GROUP BY postId
) AS v ON v.postId = p.id
LEFT JOIN (
  SELECT postId, COUNT(*) AS favorites FROM PostFavorites GROUP BY postId
) AS f ON f.postId = p.id
WHERE p.likeCount <> COALESCE(v.likes, 0)
   OR p.dislikeCount <> COALESCE(v.dislikes, 0)
   OR p.favoriteCount <> COALESCE(f.favorites, 0)
ORDER BY p.id;
