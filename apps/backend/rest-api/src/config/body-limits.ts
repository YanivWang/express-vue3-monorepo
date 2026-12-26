/** JSON 请求与净化后的文章 HTML 独立计量。实体转义可能让入库内容比请求更长。 */
export const JSON_LIMIT_KIB = 100;
export const JSON_LIMIT_BYTES = JSON_LIMIT_KIB * 1024;
