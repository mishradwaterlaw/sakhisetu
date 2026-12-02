"""arq Redis worker for concurrent and scheduled outbound communications."""

from arq.connections import RedisSettings

from app.config import get_settings
from app.services.notifications import dispatch_comms_by_id


async def dispatch_comms_job(ctx: dict, comms_id: str) -> dict:
    return await dispatch_comms_by_id(comms_id)


class WorkerSettings:
    functions = [dispatch_comms_job]
    redis_settings = RedisSettings.from_dsn(get_settings().redis_url)
    max_jobs = 20
    job_timeout = 30
