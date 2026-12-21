package nz.fuelstride.core.session

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.GeneralSecurityException
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Encrypts small session values before they are written to disk. */
public interface TokenCipher {
    /** Returns an opaque, printable ciphertext for [plaintext]. */
    public fun encrypt(plaintext: String): String

    /** Returns the plaintext, or null when [ciphertext] cannot be decrypted. */
    public fun decrypt(ciphertext: String): String?
}

/**
 * Encrypts session tokens with an AES-256-GCM key that never leaves the Android Keystore.
 *
 * Each value uses a fresh IV, stored with the ciphertext in the DataStore preference.
 */
public class KeystoreTokenCipher(private val keyAlias: String = DEFAULT_KEY_ALIAS) : TokenCipher {
    private val keyStore: KeyStore by lazy {
        KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
    }
    private val lock: Any = Any()

    override fun encrypt(plaintext: String): String = synchronized(lock) {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, secretKey())
        val iv = cipher.iv
        val encrypted = cipher.doFinal(plaintext.toByteArray(Charsets.UTF_8))
        val combined = ByteArray(1 + iv.size + encrypted.size)
        combined[0] = iv.size.toByte()
        System.arraycopy(iv, 0, combined, 1, iv.size)
        System.arraycopy(encrypted, 0, combined, 1 + iv.size, encrypted.size)
        Base64.encodeToString(combined, Base64.NO_WRAP)
    }

    @Suppress("SwallowedException")
    override fun decrypt(ciphertext: String): String? = synchronized(lock) {
        try {
            val combined = Base64.decode(ciphertext, Base64.NO_WRAP)
            if (combined.size <= MIN_COMBINED_SIZE) return null
            val ivLength = combined[0].toInt() and BYTE_MASK
            if (ivLength <= 0 || combined.size <= 1 + ivLength) return null
            val iv = combined.copyOfRange(1, 1 + ivLength)
            val encrypted = combined.copyOfRange(1 + ivLength, combined.size)
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, secretKey(), GCMParameterSpec(TAG_BITS, iv))
            String(cipher.doFinal(encrypted), Charsets.UTF_8)
        } catch (e: GeneralSecurityException) {
            null
        } catch (e: IllegalArgumentException) {
            null
        }
    }

    private fun secretKey(): SecretKey {
        val existing = keyStore.getKey(keyAlias, null) as? SecretKey
        if (existing != null) return existing
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        val specification = KeyGenParameterSpec.Builder(
            keyAlias,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(KEY_SIZE_BITS)
            .build()
        generator.init(specification)
        return generator.generateKey()
    }

    public companion object {
        public const val DEFAULT_KEY_ALIAS: String = "fuelstride.session"

        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"
        private const val KEY_SIZE_BITS = 256
        private const val TAG_BITS = 128
        private const val MIN_COMBINED_SIZE = 1 + 12 + 16
        private const val BYTE_MASK = 0xFF
    }
}
