from alembic import context
from sqlalchemy.engine import Connection

from cer10ai_motif_api.db import Base

config = context.config
connection: Connection = config.attributes["connection"]

context.configure(connection=connection, target_metadata=Base.metadata)
with context.begin_transaction():
    context.run_migrations()
