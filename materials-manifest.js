// ── Materials manifest ──
// Proof-of-concept, hand-generated from what's currently in images/ — name is
// every path segment below the top-level category folder (Bookcloth /
// woodshop components), joined with spaces, extension stripped. E.g.
// images/Bookcloth/Majilite/Finesse/Pine.png -> "Majilite Finesse Pine".
//
// Not wired to a build step yet — when images are added/renamed/removed,
// ask Claude to rescan images/ and regenerate this file.
window.MATERIALS = {
  // Board (Interior Board fill) — pulls only from woodshop components.
  woodshop: [
    { name: 'CMRB Ash', path: 'images/woodshop components/CMRB/Ash.png' },
    { name: 'CMRB Begonia', path: 'images/woodshop components/CMRB/Begonia.png' },
    { name: 'CMRB Black', path: 'images/woodshop components/CMRB/Black.png' },
    { name: 'CMRB Blue Brush', path: 'images/woodshop components/CMRB/Blue Brush.png' },
    { name: 'CMRB Breeze', path: 'images/woodshop components/CMRB/Breeze.png' },
    { name: 'CMRB Brown', path: 'images/woodshop components/CMRB/Brown.png' },
    { name: 'CMRB Bullion', path: 'images/woodshop components/CMRB/Bullion.png' },
    { name: 'CMRB Carribean', path: 'images/woodshop components/CMRB/Carribean.png' },
    { name: 'CMRB Cherry', path: 'images/woodshop components/CMRB/Cherry.png' },
    { name: 'CMRB Covered Bridge', path: 'images/woodshop components/CMRB/Covered Bridge.png' },
    { name: 'CMRB Croquet', path: 'images/woodshop components/CMRB/Croquet.png' },
    { name: 'CMRB Dino', path: 'images/woodshop components/CMRB/Dino.png' },
    { name: 'CMRB Grey Brush', path: 'images/woodshop components/CMRB/Grey Brush.png' },
    { name: 'CMRB Grey Linen', path: 'images/woodshop components/CMRB/Grey Linen.png' },
    { name: 'CMRB Himalayan', path: 'images/woodshop components/CMRB/Himalayan.png' },
    { name: 'CMRB Lathe', path: 'images/woodshop components/CMRB/Lathe.png' },
    { name: 'CMRB Maple', path: 'images/woodshop components/CMRB/Maple.png' },
    { name: 'CMRB Midnight', path: 'images/woodshop components/CMRB/Midnight.png' },
    { name: 'CMRB Ocean', path: 'images/woodshop components/CMRB/Ocean.png' },
    { name: 'CMRB Pavement', path: 'images/woodshop components/CMRB/Pavement.png' },
    { name: 'CMRB Pineapple', path: 'images/woodshop components/CMRB/Pineapple.png' },
    { name: 'CMRB Red', path: 'images/woodshop components/CMRB/Red.png' },
    { name: 'CMRB RedTrexx', path: 'images/woodshop components/CMRB/RedTrexx.png' },
    { name: 'CMRB Scworill', path: 'images/woodshop components/CMRB/Scworill.png' },
    { name: 'CMRB Slate', path: 'images/woodshop components/CMRB/Slate.png' },
    { name: 'CMRB Stainless', path: 'images/woodshop components/CMRB/Stainless.png' },
    { name: 'CMRB Storm', path: 'images/woodshop components/CMRB/Storm.png' },
    { name: 'CMRB Thickett', path: 'images/woodshop components/CMRB/Thickett.png' },
    { name: 'CMRB Timber', path: 'images/woodshop components/CMRB/Timber.png' },
    { name: 'CMRB Tuscan Marble', path: 'images/woodshop components/CMRB/Tuscan Marble.png' },
    { name: 'CMRB Walnut', path: 'images/woodshop components/CMRB/Walnut.png' },
    { name: 'CMRB White Speckle', path: 'images/woodshop components/CMRB/White Speckle.png' },
    { name: 'CMRB White White', path: 'images/woodshop components/CMRB/White White.png' },
    { name: 'CMRB Yellow', path: 'images/woodshop components/CMRB/Yellow.png' },
    { name: 'Wood Russian Birch Dark Mahogany', path: 'images/woodshop components/Wood/Russian Birch/Dark Mahogany.png' },
  ],
  // Cover Material, Corners/Tabs, Wrapped Panels, Liner/Center — share this
  // one Bookcloth list.
  bookcloth: [
    { name: 'Arrestox Midnight Blue', path: 'images/Bookcloth/Arrestox/Midnight Blue.png' },
    { name: 'Arrestox Rich Bordeaux', path: 'images/Bookcloth/Arrestox/Rich Bordeaux.png' },
    { name: 'Arrestox Slate Blue', path: 'images/Bookcloth/Arrestox/Slate Blue.png' },
    { name: 'KFL Synt3 Acero E937', path: 'images/Bookcloth/KFL/Synt3/Acero/E937.png' },
    { name: 'KFL Synt3 Memory E048 Blue', path: 'images/Bookcloth/KFL/Synt3/Memory/E048 Blue.png' },
    { name: 'KFL Synt3 Memory F316 Orange', path: 'images/Bookcloth/KFL/Synt3/Memory/F316 Orange.png' },
    { name: 'KFL Synt3 Memory F319 Lime', path: 'images/Bookcloth/KFL/Synt3/Memory/F319 Lime.png' },
    { name: 'Majilite Finesse Indigo', path: 'images/Bookcloth/Majilite/Finesse/Indigo.png' },
    { name: 'Majilite Finesse Pine', path: 'images/Bookcloth/Majilite/Finesse/Pine.png' },
    { name: 'Majilite Legacy Plum Harvest', path: 'images/Bookcloth/Majilite/Legacy/Plum Harvest.png' },
  ],
};
