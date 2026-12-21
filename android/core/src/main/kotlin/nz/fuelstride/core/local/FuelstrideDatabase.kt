package nz.fuelstride.core.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(
    entities = [
        CachedResponseEntity::class,
        OutboxEntity::class,
        SyncCursorEntity::class
    ],
    version = 1,
    exportSchema = false
)
public abstract class FuelstrideDatabase : RoomDatabase() {
    public abstract fun responseCacheDao(): ResponseCacheDao

    public abstract fun outboxDao(): OutboxDao

    public abstract fun syncCursorDao(): SyncCursorDao

    public companion object {
        public const val FILE_NAME: String = "fuelstride.db"

        public fun create(context: Context): FuelstrideDatabase =
            Room.databaseBuilder(context.applicationContext, FuelstrideDatabase::class.java, FILE_NAME).build()
    }
}
