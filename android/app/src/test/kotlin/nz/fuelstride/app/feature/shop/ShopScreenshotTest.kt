package nz.fuelstride.app.feature.shop

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeUp
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import nz.fuelstride.app.navigation.TopLevelDestination
import nz.fuelstride.core.model.Aisle
import nz.fuelstride.core.model.PriceEstimateBasis
import nz.fuelstride.core.model.QuantityUnit
import nz.fuelstride.core.model.Retailer
import nz.fuelstride.core.model.UnitPriceBasis
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.design.ChromeInsets
import nz.fuelstride.design.FloatingTabBar
import nz.fuelstride.design.FloatingTabItem
import nz.fuelstride.design.FuelstrideTheme
import nz.fuelstride.design.LocalChromeInsets
import nz.fuelstride.design.LocalGlassState
import nz.fuelstride.design.rememberGlassState
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

private const val SWIPES_TO_THE_END = 6

private data class ShopShot(val name: String, val content: @androidx.compose.runtime.Composable () -> Unit)

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class ShopScreenshotTest {
    @get:Rule
    val composeRule = createComposeRule()

    private val retailers = listOf(Retailer.PAKNSAVE, Retailer.WOOLWORTHS_NZ, Retailer.NEW_WORLD)

    private fun item(
        index: Int,
        name: String,
        quantity: Double,
        unit: QuantityUnit,
        aisle: Aisle,
        cents: Long,
        checked: Boolean = false
    ) = sampleItem(
        id = "01936c8e-1c2a-7000-8000-0000000001%02d".format(index),
        name = name,
        quantity = quantity,
        unit = unit,
        aisle = aisle,
        checked = checked,
        estimate = sampleEstimate(cents = cents, basis = PriceEstimateBasis.NATIONAL_AVERAGE, observedAt = null)
    )

    private val listItems = listOf(
        sampleItem(),
        sampleItem(
            id = SECOND_ITEM_ID,
            name = "Apples",
            quantity = 6.0,
            unit = QuantityUnit.EACH,
            aisle = Aisle.PRODUCE,
            estimate = sampleEstimate(cents = 299, basis = PriceEstimateBasis.NATIONAL_AVERAGE, observedAt = null)
        ),
        item(1, "Kūmara", 1200.0, QuantityUnit.G, Aisle.PRODUCE, 540),
        item(2, "Chicken thighs, skinless and boneless", 900.0, QuantityUnit.G, Aisle.MEAT_SEAFOOD, 1450),
        item(3, "Salmon fillets", 400.0, QuantityUnit.G, Aisle.MEAT_SEAFOOD, 1980),
        item(4, "Greek yoghurt", 1000.0, QuantityUnit.G, Aisle.DAIRY_EGGS, 750, checked = true)
    )

    private fun listContent(
        isStale: Boolean = false,
        pendingCount: Int = 0,
        pendingIds: Set<String> = emptySet(),
        checkedIds: Set<String> = emptySet(),
        refreshFailed: Boolean = false
    ): ShopListState.Content {
        val items = listItems.map { item ->
            if (item.id in checkedIds) item.copy(checked = true) else item
        }
        val list = sampleList(items = items)
        return ShopListState.Content(
            ShopListData(
                list = list,
                estimate = sampleEstimateResponse(totalCents = 8640, items = items),
                isStale = isStale,
                refreshFailed = refreshFailed,
                retailers = retailers,
                pendingSyncCount = pendingCount,
                pendingItemIds = pendingIds
            )
        )
    }

    private fun unpricedListContent(): ShopListState.Content {
        val none = sampleEstimate(
            cents = 0,
            basis = PriceEstimateBasis.NONE,
            observedAt = null,
            retailer = null
        )
        val items = listOf(
            sampleItem(estimate = none),
            sampleItem(
                id = SECOND_ITEM_ID,
                name = "Apples",
                quantity = 6.0,
                unit = QuantityUnit.EACH,
                aisle = Aisle.PRODUCE,
                estimate = none
            )
        )
        val list = sampleList(items = items)
        return ShopListState.Content(
            ShopListData(
                list = list,
                estimate = sampleEstimateResponse(totalCents = 0, items = items),
                isStale = false,
                retailers = retailers,
                pendingSyncCount = 0,
                pendingItemIds = emptySet()
            )
        )
    }

    private fun receiptLine(
        id: String,
        name: String,
        retailer: Retailer,
        priceCents: Long,
        included: Boolean = true
    ): ReceiptLine = ReceiptLine(
        id = id,
        name = name,
        brand = "Harraways",
        barcode = "9400000000012",
        retailer = retailer,
        storeName = "New World Victoria Park",
        packSize = 1000.0,
        packUnit = "g",
        priceCents = priceCents,
        unitPriceCents = priceCents,
        unitPriceBasis = UnitPriceBasis.KG,
        isSpecial = true,
        observedAt = "2026-12-20T03:15:00Z",
        included = included
    )

    private val reviewLines = listOf(
        receiptLine("line-1", "Rolled oats", Retailer.NEW_WORLD, 549),
        receiptLine("line-2", "Apples", Retailer.PAKNSAVE, 399)
    )

    private fun listShots(): List<ShopShot> = listOf(
        ShopShot("list-loading") { ShopContent(ShopListState.Loading, ShopCallbacks()) },
        ShopShot("list-empty") { ShopContent(ShopListState.Empty, ShopCallbacks()) },
        ShopShot("list-error") {
            ShopContent(
                ShopListState.Error(LoadErrorKind.API, "Something went wrong loading your list."),
                ShopCallbacks()
            )
        },
        ShopShot("list-content") { ShopContent(listContent(), ShopCallbacks()) },
        ShopShot("list-unpriced") { ShopContent(unpricedListContent(), ShopCallbacks()) },
        ShopShot("list-all-ticked") {
            ShopContent(listContent(checkedIds = listItems.map { it.id }.toSet()), ShopCallbacks())
        },
        ShopShot("list-not-refreshed") {
            ShopContent(listContent(isStale = true, refreshFailed = true), ShopCallbacks())
        },
        ShopShot("list-offline") {
            ShopContent(
                listContent(
                    isStale = true,
                    pendingCount = 1,
                    pendingIds = setOf(ITEM_ID),
                    checkedIds = setOf(ITEM_ID)
                ),
                ShopCallbacks()
            )
        }
    )

    private fun pantryShots(): List<ShopShot> = listOf(
        ShopShot("pantry-loading") { PantryContent(PantryUiState(PantryListState.Loading), PantryCallbacks()) },
        ShopShot("pantry-empty") { PantryContent(PantryUiState(PantryListState.Empty), PantryCallbacks()) },
        ShopShot("pantry-error") {
            PantryContent(
                PantryUiState(PantryListState.Error(LoadErrorKind.API, "Something went wrong loading your pantry.")),
                PantryCallbacks()
            )
        },
        ShopShot("pantry-content") {
            PantryContent(
                PantryUiState(
                    PantryListState.Content(
                        items = listOf(
                            samplePantryItem(),
                            samplePantryItem(
                                id = "01936c8e-1c2a-7000-8000-000000000016",
                                name = "Harraways oats",
                                quantity = 1.0,
                                unit = QuantityUnit.EACH,
                                expiresOn = null
                            )
                        ),
                        isStale = false,
                        pendingSyncCount = 0
                    )
                ),
                PantryCallbacks()
            )
        },
        ShopShot("pantry-offline") {
            PantryContent(
                PantryUiState(
                    PantryListState.Content(
                        items = listOf(samplePantryItem()),
                        isStale = true,
                        pendingSyncCount = 1
                    )
                ),
                PantryCallbacks()
            )
        }
    )

    private fun priceBookShots(): List<ShopShot> = listOf(
        ShopShot("price-book-loading") { PriceBookContent(PriceBookState.Loading, PriceBookCallbacks()) },
        ShopShot("price-book-error") {
            PriceBookContent(
                PriceBookState.Error(LoadErrorKind.OFFLINE, "Connect to add prices to your price book."),
                PriceBookCallbacks()
            )
        },
        ShopShot("price-book-content") {
            PriceBookContent(
                PriceBookState.Content(
                    retailers = retailers,
                    form = PriceFormState(
                        name = "Rolled oats",
                        brand = "Harraways",
                        retailer = Retailer.NEW_WORLD,
                        storeName = "New World Victoria Park",
                        packSize = "500",
                        packUnit = "g",
                        price = "4.50",
                        isSpecial = true
                    )
                ),
                PriceBookCallbacks()
            )
        },
        ShopShot("price-book-validation") {
            PriceBookContent(
                PriceBookState.Content(
                    retailers = retailers,
                    form = PriceFormState(name = "Rolled oats", packSize = "500", packUnit = "g", price = "four"),
                    error = "Enter a price in dollars, like 5.49."
                ),
                PriceBookCallbacks()
            )
        },
        ShopShot("price-book-saved") {
            PriceBookContent(
                PriceBookState.Content(
                    retailers = retailers,
                    form = PriceFormState(retailer = Retailer.NEW_WORLD),
                    notice = "Price saved for Rolled oats."
                ),
                PriceBookCallbacks()
            )
        }
    )

    private fun receiptShots(): List<ShopShot> = listOf(
        ShopShot("receipt-source") { ReceiptContent(ReceiptState.Source, null, ReceiptCallbacks()) },
        ShopShot("receipt-reading") { ReceiptContent(ReceiptState.Reading, null, ReceiptCallbacks()) },
        ShopShot("receipt-review") {
            ReceiptContent(ReceiptState.Review(reviewLines), null, ReceiptCallbacks())
        },
        ShopShot("receipt-review-error") {
            ReceiptContent(
                ReceiptState.Review(
                    lines = listOf(reviewLines[1]),
                    error = "You're offline. 1 of 2 lines were saved. Connect to save the rest."
                ),
                null,
                ReceiptCallbacks()
            )
        },
        ShopShot("receipt-saved") { ReceiptContent(ReceiptState.Saved(2), null, ReceiptCallbacks()) },
        ShopShot("receipt-error") {
            ReceiptContent(
                ReceiptState.Error(
                    kind = LoadErrorKind.API,
                    message = "Couldn't read the receipt. Try another photo.",
                    canRetry = true
                ),
                null,
                ReceiptCallbacks()
            )
        },
        ShopShot("receipt-offline") {
            ReceiptContent(
                ReceiptState.Error(
                    kind = LoadErrorKind.OFFLINE,
                    message = "You're offline. Connect to read a receipt.",
                    canRetry = true
                ),
                null,
                ReceiptCallbacks()
            )
        }
    )

    private fun allShots(): List<ShopShot> = listShots() + pantryShots() + priceBookShots() + receiptShots()

    private val contentShots = setOf(
        "list-content",
        "list-unpriced",
        "pantry-content",
        "price-book-content",
        "receipt-review"
    )

    @Test
    fun lightScreenshots() {
        captureAll(dark = false, suffix = "light", shots = allShots())
    }

    @Test
    fun darkScreenshots() {
        captureAll(dark = true, suffix = "dark", shots = allShots())
    }

    @Test
    fun largeTextScreenshots() {
        captureAll(dark = false, suffix = "font200", shots = allShots().filter { it.name in contentShots }, scale = 2f)
    }

    @Test
    fun shellScreenshot() {
        captureAll(dark = true, suffix = "dark", shots = listOf(ShopShot("list-in-shell") { InShell() }))
    }

    @Composable
    private fun InShell() {
        val glass = rememberGlassState()
        CompositionLocalProvider(
            LocalGlassState provides glass,
            LocalChromeInsets provides ChromeInsets(top = 0.dp, bottom = 96.dp)
        ) {
            Box(modifier = Modifier.fillMaxSize()) {
                ShopContent(listContent(), ShopCallbacks())
                Box(modifier = Modifier.align(Alignment.BottomCenter)) {
                    FloatingTabBar(
                        items = TopLevelDestination.entries.map { destination ->
                            FloatingTabItem(
                                label = stringResource(destination.labelRes),
                                energy = destination.energy,
                                glyph = destination.glyph,
                                selected = destination == TopLevelDestination.Shop,
                                onClick = {}
                            )
                        }
                    )
                }
            }
        }
    }

    @Test
    fun shellScrolledToTheEndClearsTheClusterAndTabBar() {
        composeRule.setContent {
            FuelstrideTheme(darkTheme = true, dynamicColor = false) { InShell() }
        }
        repeat(SWIPES_TO_THE_END) { composeRule.onRoot().performTouchInput { swipeUp() } }
        composeRule.waitForIdle()

        val clusterTop = composeRule.onNodeWithContentDescription("Scan receipt").getUnclippedBoundsInRoot().top
        listOf("Share list", "Copy list").forEach { action ->
            val bottom = composeRule.onNodeWithContentDescription(action).getUnclippedBoundsInRoot().bottom
            assertTrue("$action ends at $bottom, under the cluster at $clusterTop", bottom <= clusterTop)
        }
        composeRule.onRoot().captureRoboImage("src/test/screenshots/shop-list-in-shell-end-dark.png")
    }

    private fun captureAll(dark: Boolean, suffix: String, shots: List<ShopShot>, scale: Float = 1f) {
        val selected = mutableIntStateOf(0)
        composeRule.setContent {
            val density = LocalDensity.current
            CompositionLocalProvider(LocalDensity provides Density(density.density, scale)) {
                FuelstrideTheme(darkTheme = dark, dynamicColor = false) {
                    Box(modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.surface)) {
                        // A fresh composition per shot, so no scroll or animation state carries over.
                        key(selected.intValue) { shots[selected.intValue].content() }
                    }
                }
            }
        }
        shots.forEachIndexed { index, shot ->
            composeRule.runOnIdle { selected.intValue = index }
            composeRule.waitForIdle()
            composeRule.onRoot().captureRoboImage("src/test/screenshots/shop-${shot.name}-$suffix.png")
        }
    }
}
