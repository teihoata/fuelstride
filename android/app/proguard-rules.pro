# R8 rules for the release build. Keep rules here are checked by ReleaseConfigurationTest
# and the release bundle is built in CI.

-keepattributes *Annotation*, InnerClasses, Signature, EnclosingMethod, Exceptions

# kotlinx.serialization: keep the generated serializers, companion serializers and model fields
# for every @Serializable class the contract fixtures decode at runtime.
-keep,includedescriptorclasses class nz.fuelstride.**$$serializer { *; }
-keep class nz.fuelstride.** {
    *** Companion;
}
-keepclasseswithmembers class nz.fuelstride.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep @kotlinx.serialization.Serializable class nz.fuelstride.** { *; }

# Room creates its generated database implementation by reflection.
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class nz.fuelstride.core.local.** { *; }

# WorkManager instantiates the health sync worker by class name.
-keep class nz.fuelstride.core.sync.HealthSyncWorker { <init>(...); }
-keep class * extends androidx.work.ListenableWorker { <init>(...); }

# Health Connect record classes are read by reflection through Parcelable/record helpers.
-keep class androidx.health.connect.client.records.** { *; }

# Ktor's CIO engine and optional dependencies reference classes that are not present on Android.
-dontwarn org.slf4j.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn com.sun.jndi.**
-dontwarn java.lang.management.**
-dontwarn javax.naming.**
-dontwarn kotlinx.coroutines.debug.**
