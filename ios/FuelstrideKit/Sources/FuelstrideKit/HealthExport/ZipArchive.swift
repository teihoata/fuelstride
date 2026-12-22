import CZlib
import Foundation

/// One file inside a zip.
public struct ZipEntry: Equatable, Sendable {
    public let name: String
    public let compressedSize: UInt64
    public let uncompressedSize: UInt64
    let method: UInt16
    let flags: UInt16
    let localHeaderOffset: UInt64
}

/// Reads a zip from disk a piece at a time: the directory first, then one entry as a stream of
/// chunks, so a file of any size needs only a small, fixed amount of memory.
public struct ZipArchive {
    static let chunkSize = 256 * 1024
    private static let maxDirectoryBytes: UInt64 = 32 * 1024 * 1024

    private let handle: FileHandle
    private let length: UInt64
    public let entries: [ZipEntry]

    public init(url: URL) throws {
        guard let handle = try? FileHandle(forReadingFrom: url) else {
            throw HealthExportError.unreadable
        }
        self.handle = handle
        do {
            length = try handle.seekToEnd()
            entries = try Self.readDirectory(handle, length: length)
        } catch let error as HealthExportError {
            try? handle.close()
            throw error
        } catch {
            try? handle.close()
            throw HealthExportError.unreadable
        }
    }

    public func close() {
        try? handle.close()
    }

    /// Streams an entry's unzipped bytes. `body` returns false to stop early. Never produces more
    /// than `limit` bytes, whatever the directory claims.
    public func read(
        _ entry: ZipEntry,
        limit: UInt64,
        body: (UnsafeBufferPointer<UInt8>) throws -> Bool
    ) throws {
        // Bit 0 of the flags is encryption; method 0 is stored and 8 is deflate.
        guard entry.flags & 1 == 0, entry.method == 0 || entry.method == 8 else {
            throw HealthExportError.unsupportedZip
        }
        let header = try bytes(at: entry.localHeaderOffset, count: 30)
        guard Self.u32(header, 0) == 0x0403_4b50 else { throw HealthExportError.damaged }
        let start = entry.localHeaderOffset + 30 + UInt64(Self.u16(header, 26)) + UInt64(Self.u16(header, 28))
        guard start <= length, entry.compressedSize <= length - start else {
            throw HealthExportError.damaged
        }
        try handle.seek(toOffset: start)
        if entry.method == 0 {
            try readStored(entry, limit: limit, body: body)
        } else {
            try inflateEntry(entry, limit: limit, body: body)
        }
    }

    private func nextChunk(remaining: inout UInt64) throws -> Data {
        let count = Int(min(remaining, UInt64(Self.chunkSize)))
        guard let data = try handle.read(upToCount: count), !data.isEmpty else {
            throw HealthExportError.damaged
        }
        remaining -= UInt64(data.count)
        return data
    }

    private func readStored(
        _ entry: ZipEntry,
        limit: UInt64,
        body: (UnsafeBufferPointer<UInt8>) throws -> Bool
    ) throws {
        guard entry.compressedSize <= limit else { throw HealthExportError.tooLarge }
        var remaining = entry.compressedSize
        while remaining > 0 {
            let more = try draining {
                let data = try nextChunk(remaining: &remaining)
                return try data.withUnsafeBytes { try body($0.bindMemory(to: UInt8.self)) }
            }
            if !more { return }
        }
    }

    private func inflateEntry(
        _ entry: ZipEntry,
        limit: UInt64,
        body: (UnsafeBufferPointer<UInt8>) throws -> Bool
    ) throws {
        // zlib keeps a pointer to the stream, so it needs an address that never moves.
        let stream = UnsafeMutablePointer<z_stream>.allocate(capacity: 1)
        stream.initialize(to: z_stream())
        defer {
            stream.deinitialize(count: 1)
            stream.deallocate()
        }
        guard fs_inflate_init_raw(stream) == Z_OK else { throw HealthExportError.damaged }
        defer { inflateEnd(stream) }

        var output = [UInt8](repeating: 0, count: Self.chunkSize)
        var remaining = entry.compressedSize
        var produced: UInt64 = 0
        var finished = false
        while !finished {
            guard remaining > 0 else { throw HealthExportError.damaged }
            finished = try draining {
                var input = try nextChunk(remaining: &remaining)
                let count = input.count
                return try input.withUnsafeMutableBytes { raw -> Bool in
                    stream.pointee.next_in = raw.bindMemory(to: UInt8.self).baseAddress
                    stream.pointee.avail_in = uInt(count)
                    repeat {
                        let (status, written) = output.withUnsafeMutableBufferPointer { buffer in
                            stream.pointee.next_out = buffer.baseAddress
                            stream.pointee.avail_out = uInt(buffer.count)
                            let status = inflate(stream, Z_NO_FLUSH)
                            return (status, buffer.count - Int(stream.pointee.avail_out))
                        }
                        // Z_BUF_ERROR only means this input is used up.
                        guard status == Z_OK || status == Z_STREAM_END || status == Z_BUF_ERROR else {
                            throw HealthExportError.damaged
                        }
                        produced += UInt64(written)
                        guard produced <= limit else { throw HealthExportError.tooLarge }
                        if written > 0 {
                            let more = try output.withUnsafeBufferPointer {
                                try body(UnsafeBufferPointer(rebasing: $0[0..<written]))
                            }
                            if !more { return true }
                        }
                        if status == Z_STREAM_END { return true }
                        if status == Z_BUF_ERROR { break }
                    } while stream.pointee.avail_in > 0 || stream.pointee.avail_out == 0
                    return false
                }
            }
        }
    }

    private func bytes(at offset: UInt64, count: Int) throws -> [UInt8] {
        try Self.bytes(handle, length: length, at: offset, count: count)
    }

    private static func bytes(_ handle: FileHandle, length: UInt64, at offset: UInt64, count: Int) throws -> [UInt8] {
        guard count >= 0, offset <= length, UInt64(count) <= length - offset else {
            throw HealthExportError.damaged
        }
        try handle.seek(toOffset: offset)
        guard let data = try handle.read(upToCount: count), data.count == count else {
            throw HealthExportError.damaged
        }
        return [UInt8](data)
    }

    private static func u16(_ bytes: [UInt8], _ at: Int) -> UInt16 {
        UInt16(bytes[at]) | UInt16(bytes[at + 1]) << 8
    }

    private static func u32(_ bytes: [UInt8], _ at: Int) -> UInt32 {
        UInt32(u16(bytes, at)) | UInt32(u16(bytes, at + 2)) << 16
    }

    private static func u64(_ bytes: [UInt8], _ at: Int) -> UInt64 {
        UInt64(u32(bytes, at)) | UInt64(u32(bytes, at + 4)) << 32
    }

    private static func readDirectory(_ handle: FileHandle, length: UInt64) throws -> [ZipEntry] {
        // The end record is at the very end, after an optional comment of at most 65,535 bytes.
        guard length >= 22 else { throw HealthExportError.notAZip }
        let first = try bytes(handle, length: length, at: 0, count: 4)
        guard first[0] == 0x50, first[1] == 0x4b else { throw HealthExportError.notAZip }
        let tailCount = Int(min(length, 22 + 65_535))
        let tailStart = length - UInt64(tailCount)
        let tail = try bytes(handle, length: length, at: tailStart, count: tailCount)
        guard let end = stride(from: tailCount - 22, through: 0, by: -1).first(where: {
            u32(tail, $0) == 0x0605_4b50
        }) else {
            throw HealthExportError.damaged
        }
        var count = UInt64(u16(tail, end + 10))
        var size = UInt64(u32(tail, end + 12))
        var offset = UInt64(u32(tail, end + 16))
        // Zip64: the real values are in a second record, found through a locator before the end.
        let endOffset = tailStart + UInt64(end)
        if endOffset >= 20 {
            let locator = try bytes(handle, length: length, at: endOffset - 20, count: 20)
            if u32(locator, 0) == 0x0706_4b50 {
                let record = try bytes(handle, length: length, at: u64(locator, 8), count: 56)
                guard u32(record, 0) == 0x0606_4b50 else { throw HealthExportError.damaged }
                count = u64(record, 32)
                size = u64(record, 40)
                offset = u64(record, 48)
            }
        }
        guard size <= maxDirectoryBytes else { throw HealthExportError.tooLarge }
        let directory = try bytes(handle, length: length, at: offset, count: Int(size))
        return try parseDirectory(directory, count: count)
    }

    private static func parseDirectory(_ directory: [UInt8], count: UInt64) throws -> [ZipEntry] {
        var entries: [ZipEntry] = []
        var position = 0
        for _ in 0..<count {
            guard position + 46 <= directory.count, u32(directory, position) == 0x0201_4b50 else {
                throw HealthExportError.damaged
            }
            let nameLength = Int(u16(directory, position + 28))
            let extraLength = Int(u16(directory, position + 30))
            let commentLength = Int(u16(directory, position + 32))
            let nameStart = position + 46
            let next = nameStart + nameLength + extraLength + commentLength
            guard next <= directory.count else { throw HealthExportError.damaged }
            var compressed = UInt64(u32(directory, position + 20))
            var uncompressed = UInt64(u32(directory, position + 24))
            var local = UInt64(u32(directory, position + 42))
            var extra = nameStart + nameLength
            let extraEnd = extra + extraLength
            while extra + 4 <= extraEnd {
                let id = u16(directory, extra)
                let fieldLength = Int(u16(directory, extra + 2))
                var field = extra + 4
                guard field + fieldLength <= extraEnd else { break }
                // Zip64 extended information: only the values that overflowed, in this order.
                if id == 0x0001 {
                    func take(_ value: inout UInt64) {
                        guard value == 0xffff_ffff, field + 8 <= extra + 4 + fieldLength else { return }
                        value = u64(directory, field)
                        field += 8
                    }
                    take(&uncompressed)
                    take(&compressed)
                    take(&local)
                }
                extra += 4 + fieldLength
            }
            entries.append(
                ZipEntry(
                    name: String(bytes: directory[nameStart..<nameStart + nameLength], encoding: .utf8) ?? "",
                    compressedSize: compressed,
                    uncompressedSize: uncompressed,
                    method: u16(directory, position + 10),
                    flags: u16(directory, position + 8),
                    localHeaderOffset: local
                )
            )
            position = next
        }
        return entries
    }
}

/// Apple platforms free the temporary objects of a file read only when a pool drains, so a long
/// loop needs its own pool to stay flat. Linux has no pools and no need of one.
func draining<T>(_ body: () throws -> T) rethrows -> T {
    #if canImport(ObjectiveC)
    try autoreleasepool(invoking: body)
    #else
    try body()
    #endif
}
