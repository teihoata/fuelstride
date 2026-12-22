// swift-tools-version: 6.0
// Swift 6 language mode enables complete concurrency checking.
// The package builds and tests on Linux as well as macOS. Apple platforms use CryptoKit; Linux,
// which has none, takes the same API from swift-crypto.

import PackageDescription

let package = Package(
    name: "FuelstrideKit",
    platforms: [
        .iOS(.v17),
        // Swift Testing and Observation view models run against the macOS host in CI.
        .macOS(.v14),
    ],
    products: [
        .library(name: "FuelstrideKit", targets: ["FuelstrideKit"]),
        .library(name: "FuelstrideDesign", targets: ["FuelstrideDesign"]),
    ],
    dependencies: [
        .package(url: "https://github.com/apple/swift-crypto.git", from: "5.4.0")
    ],
    targets: [
        // The system's zlib, to inflate the Apple Health export zip. Nothing is downloaded.
        .systemLibrary(name: "CZlib"),
        .target(
            name: "FuelstrideKit",
            dependencies: [
                "CZlib",
                .product(name: "Crypto", package: "swift-crypto", condition: .when(platforms: [.linux]))
            ]
        ),
        .target(name: "FuelstrideDesign"),
        .testTarget(
            name: "FuelstrideKitTests",
            dependencies: ["FuelstrideKit", "CZlib"],
            resources: [.copy("Fixtures")]
        ),
        .testTarget(name: "FuelstrideDesignTests", dependencies: ["FuelstrideDesign"]),
    ],
    swiftLanguageModes: [.v6]
)
