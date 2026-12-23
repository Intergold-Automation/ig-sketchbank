# backend/db_seed.py
from app.database.database import SessionLocal
from app.database import models
from app.routers.auth import hash_password

INITIAL_USERS = [
    ("admin", "pass123", "admin"),
    ("design", "pass123", "designer"),
    ("merchandiser", "pass123", "merchandiser"),
]

CASCADE_DATA = {
    "Ring": {
        "Wedding Band": {"sub1": ["1/2 eternity", "full eternity"], "sub2": ["Classic", "Baguette", "Vintage", "TM", "Colour Diamond", "Colour Stone"]},
        "Anniversary Band": {"sub1": ["1/2 eternity", "full eternity"], "sub2": ["Classic", "Baguette", "Vintage", "Fancy shape diamond", "TM", "Colour Diamond", "Colour Stone"]},
        "Bands": {"sub1": ["5 stone", "7 stone", "9 stone"], "sub2": ["fancy shape diamond", "TM"]},
        "Fashion Bands": {"sub1": ["Full Eternity", "Half Eternity", "Stackable", "broad", "Basic"], "sub2": ["Basic", "Baguette", "Fancy Shape of Diamond", "TM", "Colour Diamond", "Colour Stone", "Chevron", "bold gold", "rope / texture", "cross over / over under / twist", "cross", "heart", "infinity", "alphabet", "zodiac", "hamsa", "butterfly"]},
        "Bridal Set": {"sub1": ["Sol", "Sol+", "Single Stone", "3 stone", "Cluster", "Composite", "Multistone", "Quad", "Fancy"], "sub2": ["Classic", "Vintage", "Single Halo", "Double Halo", "Semimount", "Baguette", "Hidden Halo", "fancy shape diamond", "fancy", "Texture", "TM", "Colour Diamond", "Colour Stone", "Color Stone"]},
        "Trio Bridal Set": {"sub1": ["Sol", "Sol+", "Single Stone", "3 stone", "Cluster", "Composite", "Multistone", "Quad", "Fancy"], "sub2": ["Classic", "Vintage", "Single Halo", "Double Halo", "Semimount", "Baguette", "Hidden Halo", "fancy shape diamond", "fancy", "Texture", "TM", "Colour Diamond", "Colour Stone", "Color Stone"]},
        "Quin Bridal Set": {"sub1": ["Sol", "Sol+", "Single Stone", "3 stone", "Cluster", "Composite", "Multistone", "Quad", "Fancy"], "sub2": ["Classic", "Vintage", "Single Halo", "Double Halo", "Semimount", "Baguette", "Hidden Halo", "fancy shape diamond", "fancy", "Texture", "TM", "Colour Diamond", "Colour Stone", "Color Stone"]},
        "Fashion Rings": {"sub1": ["Multistone", "Cluster", "Composite", "Fancy Shape of Diamond", "Heart"], "sub2": ["Classic", "Vintage", "Baguette", "Fancy shape diamond", "TM", "Colour Diamond", "Color Stone"]},
        "Promise Ring": {"sub1": ["Cluster", "Single stone", "3 stone"], "sub2": ["Classic", "Vintage", "Single Halo", "Double Halo", "Baguette", "TM", "Colour Diamond", "Colour Stone"]},
        "Engagement Ring": {"sub1": ["Sol", "Sol+", "Cluster", "Composite", "Multistone", "3 stone", "Quad", "Fancy Shape of Diamond"], "sub2": ["Classic", "Vintage", "Single Halo", "Double Halo", "Semimount", "Baguette", "fancy shape diamond", "TM", "Colour Diamond", "Colour Stone"]},
        "Enhancer": {"sub1": [], "sub2": ["Vintage", "Color Stone", "Colour Diamond", "Baguette", "TM", "Fancy Shape of Diamond"]},
        "Stand Alone": {"sub1": ["RHR/ Cocktail", "Cross", "couple Band", "Mens"], "sub2": ["Fancy Shape of Diamond", "Chevron", "cross over / over under / twist", "Multistone", "bold gold", "rope / texture", "cross", "heart", "infinity", "alphabet", "zodiac", "hamsa", "butterfly", "Baguette", "Color Diamond", "Color Stone", "Classic", "TM"]},
    },
    "Earring": {
        "Studs": {"sub1": ["Sol", "Sol+", "Cluster", "Composite", "Multistone", "Fashion"], "sub2": ["Classic", "Baguette", "Fancy Shape of Diamond", "Bold Gold", "texture", "TM", "Color diamond", "Color stone", "3 stone", "Single Halo", "Double Halo", "Micro pave", "Heart", "Cross", "Charms", "Geometric", "Flat Back"]},
        "Hoops": {"sub1": ["Basic", "Fashion", "J-Hoop", "Cluster", "Composite", "Multistone", "Two Row", "3 stone"], "sub2": ["Classic", "Bold gold", "Baguette", "Front Back / Inside out", "Color stone", "Color diamond", "TM", "Fancy Shape of Diamond", "Criss Cross", "Cross", "Heart", "Inside Out", "texture"]},
        "Huggies": {"sub1": ["Basic", "Fashion", "J-Huggie", "Cluster", "Composite", "Multistone", "3 stone"], "sub2": ["Classic", "Micro pave", "Bold gold", "Baguette", "Color diamond", "Color Stone", "TM", "Fancy Shape of Diamond", "Geometric", "texture", "Cross", "Heart"]},
        "Danglers": {"sub1": ["Basic", "Fashion", "Cluster", "Composite", "Multistone", "3 Stone"], "sub2": ["Classic", "Bold gold", "Baguette", "Color stone", "Color diamond", "TM", "Fancy Shape of Diamond", "Cross", "Heart", "Geometric", "Quads", "Texture"]},
        "Ear crawlers": {"sub1": ["Basic"], "sub2": ["Sol"]},
        "Ear Party": {"sub1": ["Fashion"], "sub2": ["Cuff"]},
        "Multi wearable": {"sub1": ["Cluster", "Composite", "Multistone", "Classic", "Jacket"], "sub2": ["Helix", "Bold Gold", "Baguette", "Color Stone", "Color Diamond", "Fancy Shape Diamond", "Classic"]},
    },
    "Bangle": {
        "Basic": {"sub1": ["Classic", "Cluster", "Composite", "Mutlistone", "Fancy Shape of Diamond"], "sub2": ["Classic", "TM", "Single Halo", "Color Diamond", "Color Stone"]},
        "Fashion": {"sub1": ["Classic", "Cluster", "Composite", "Fancy shape diamond", "Heart", "Infinity", "Cross"], "sub2": ["Pave", "Cuff", "TM", "Bold Gold", "Classic", "Flexible", "Colour Diamond", "Colour Stone"]},
    },
    "Bracelet": {
        "Tennis Bracelet": {"sub1": ["Single Line", "Cluster", "Composite", "Multistone"], "sub2": ["Classic", "Single halo", "Double Halo", "Bold Gold", "Fancy Shape of Diamond", "TM", "Color diamond", "Color stone"]},
        "Fashion Bracelet": {"sub1": ["Classic", "Cluster", "Composite", "Multistone", "Heart", "Infinity"], "sub2": ["Classic", "TM", "Color Stone", "Colour Diamond", "Fancy Shape of Diamond"]},
        "Bolo Bracelets": {"sub1": ["Classic", "Cluster", "Composite", "Multistone", "Bar", "Heart", "Infinity"], "sub2": ["Classic", "Bold Gold", "Geometric", "Stackable", "Color Diamond", "Color Stone", "Baguette", "TM"]},
        "Chain Bracelet": {"sub1": ["Classic"], "sub2": ["Classic"]},
        "Thread Bracelet": {"sub1": ["Cluster"], "sub2": ["Charm"]},
        "Charm Bracelets": {"sub1": ["Multistone"], "sub2": ["Fancy"]},
        "Mens Bracelet": {"sub1": ["Heart", "Infinity", "Circle", "Bar"], "sub2": ["Baguette", "TM", "Color Diamond", "Color Stone", "Cross", "Lock and Key"]},
    },
    "Pendant": {
        "Basic": {"sub1": ["Sol", "Sol+", "Cluster", "Composite", "Multistone", "Basic"], "sub2": ["Classic", "Single Halo", "Double Halo", "Fancy Shape of Diamond", "Quad", "TM", "Colour Diamond", "Color Stone"]},
        "3Stone": {"sub1": ["Sol", "Sol+", "Cluster", "Composite", "Multistone", "Basic"], "sub2": ["Classic", "Single Halo", "Double Halo", "Fancy Shape of Diamond", "Quad", "TM", "Colour Diamond", "Color Stone"]},
        "Fashion1": {"sub1": ["Cluster", "Composite", "Multistone", "Circle", "Heart", "Cross"], "sub2": ["Classic", "Single Halo", "Fancy Shape Diamond", "Baguette", "Micro Pave", "Bold Gold", "Texture", "TM"]},
        "Fashion2": {"sub1": ["Infinity", "Keys", "Lock and Keys", "Lockets", "Medallion", "Zodiac / Alphabet"], "sub2": ["Classic", "Baguette", "Bold gold", "TM", "Color diamond", "Color stone", "Micro pave", "Texture"]},
    },
    "Necklace": {
        "Basic": {"sub1": ["Tennis", "Sol", "Sol+", "Cluster", "Composite", "Multistone", "Choker", "3-Stone/5-stone"], "sub2": ["Classic", "Single Halo", "Double Halo", "Composite", "Multistone", "Cluster", "Fancy Shape of Diamond", "TM"]},
        "Fashion": {"sub1": ["Y Necklace", "Bar necklace", "Diamond by yard", "Circle", "Heart", "Cross", "Cluster", "Composite", "Choker", "Paper Clip"], "sub2": ["Classic", "Layering", "Color Stone", "Colour Diamond", "Cluster", "Baguette", "Chevron", "Fancy Shape of Diamond", "TM", "Bold gold"]},
    },
}

METALS = ["White gold", "Yellow gold", "Rose gold", "Silver", "Platinum"]
DIAMONDS = ["LGD", "Mining", "Both"]
SHAPES = ["Round", "Pear", "Princess", "Baguette", "Oval", "Marquise"]
CUTS = ["Full - Brilliant", "Single", "Modified"]
COLOUR_STONES = ["Ruby", "Sapphire", "Emerald", "amethyst", "citrine", "quartz"]
MARKETS = ["AU", "UK", "EU", "FR", "USO", "USM", "ROW"]
SETTING_TYPES = ["Prong", "Bezel", "Pave", "Channel", "Tension", "Halo", "Flush", "Invisible"]
VIEW_TYPES = [
    ("Front View", "fv"),
    ("Top View", "tv"),
    ("Side View", "sv"),
    ("3D View", "3d"),
    ("Reference", "ref"),
]

DESIGN_BRIEFS = []  # Add any starter brief names later, or manage them from Master Data

# (short_code) - all seeded as is_active=True
DESIGNERS = [
    "NA",
    "AB1",
    "AD1",
    "AP",
    "AP1",
    "AS3",
    "AM1",
    "BP1",
    "C1",
    "DA1",
    "DS1",
    "EA1",
    "FM1",
    "HD1",
    "HP1",
    "HP2",
    "IA1",
    "IJ1",
    "JK1",
    "JP1",
    "JP2",
    "KD1",
    "MA2",
    "MG1",
    "MK1",
    "MP1",
    "MP3",
    "NJ1",
    "NS1",
    "NV1",
    "OS",
    "PA1",
    "PK1",
    "PN1",
    "PP2",
    "PR1",
    "PS2",
    "PT1",
    "PV1",
    "PW1",
    "RA1",
    "RAS1",
    "RG1",
    "RS2",
    "SG2",
    "SK",
    "SM2",
    "SN1",
    "SN2",
    "SP3",
    "SS2",
    "SS3",
    "SS5",
    "SIJ1",
    "SJ1",
    "SR2",
    "SW1",
    "TD1",
    "TM2",
    "TN1",
    "US1",
    "YP1",
    "YV1",
    "Graphics",
    "Insta Support Team",
    "Excel Support Team",
]

# (customer_number, customer_name, customer_group)
CUSTOMERS = [
    ("10339", "CHRIST Division COOP", "ANRO"),
    ("910339", "CHRIST Division COOP.", "ANRO"),
    ("10281", "CHRIST UHREN+SCHMUCK DIVISION OF COOP", "ANRO"),
    ("910281", "CHRIST UHREN+SCHMUCK DIVISION OF COOP.", "ANRO"),
    ("10166", "DOROTHEUM GMBH & CO KG", "ANRO"),
    ("910166", "DOROTHEUM GMBH & CO KG.", "ANRO"),
    ("900039", "Ehninger und Schwarz by Dorotheum GmbH", "ANRO"),
    ("10305", "Gold Spain", "ANRO"),
    ("10158", "INTERGOLD EUROPE NV", "ANRO"),
    ("910158", "INTERGOLD EUROPE NV.", "ANRO"),
    ("10168", "KLECKOW GMBH", "ANRO"),
    ("101730", "MAX FROHLICH GMBH.", "ANRO"),
    ("10209", "RONALD SCHWARZER GMBH.", "ANRO"),
    ("101720", "S. PAUKNER GMBH.", "ANRO"),
    ("10246", "SNW HONG KONG LTD", "ANRO"),
    ("102060", "STARLIT S.R.O.", "ANRO"),
    ("9102060", "STARLIT S.R.O..", "ANRO"),
    ("91020600", "STARLIT S.R.O...", "ANRO"),
    ("10095", "APART", "APART"),
    ("10219", "R2 CENTER SP. Z.O.O.", "APART"),
    ("610219", "R2 CENTER SP.Z.O.O", "APART"),
    ("10201", "ASHI DIAMONDS L L C.", "ASHI"),
    ("10293", "DIAMANTA GROUP", "DIAMANTA"),
    ("10253", "SCOPTIC PTY LTD (DURAFLEX GROUP AUSTRALIA)", "DURAFLEX"),
    ("610253", "SCOPTIC PTY LTD. (DURAFLEX GROUP AUSTRALIA)", "DURAFLEX"),
    ("10264", "A.N.G GROUP", "FRASER HART-UK"),
    ("310264", "A.N.G GROUP..", "FRASER HART-UK"),
    ("10214", "FRASER HART LIMITED", "FRASER HART-UK"),
    ("310214", "FRASER HART LIMITED...", "FRASER HART-UK"),
    ("10010", "INTERGOLD EUROPE", "IGEU"),
    ("610010", "INTERGOLD EUROPE.", "IGEU"),
    ("10027", "SIPLEC", "IGEU"),
    ("10298", "R K KALATI COMPANY LLC", "KALATI"),
    ("10244", "KLENOTY AURUM S.R.O", "KLENOTY"),
    ("610244", "KLENOTY AURUM S.R.O.", "KLENOTY"),
    ("10324", "Leslie Donn ltd", "Leslie Donn ltd"),
    ("910324", "Leslie Donn ltd.", "Leslie Donn ltd"),
    ("910242", "LUMOS SCINTILLATION  INC.", "LUMOS RB INC"),
    ("910020", "LUMOS SCINTILLATION INC- 910020", "LUMOS RB INC"),
    ("910200", "LUMOS SCINTILLATION INC..", "LUMOS RB INC"),
    ("910042", "LUMOS SCINTILLATION INC....", "LUMOS RB INC"),
    ("910294", "LIYA TRADING FZCO.", "LIYA"),
    ("910252", "LUXURY BRAND HOLDINGS INC", "LUXURY BRAND HOLDINGS INC"),
    ("10252", "LUXURY BRAND HOLDINGS, INC", "LUXURY BRAND HOLDINGS INC"),
    ("10284", "MICHAEL HILL JEWELLER (CANADA) LTD", "MHJ"),
    ("810284", "MICHAEL HILL JEWELLER (CANADA) LTD.", "MHJ"),
    ("910284", "MICHAEL HILL JEWELLER (CANADA) LTD..", "MHJ"),
    ("10141", "MICHAEL HILL MANUFACTURING PTY LTD", "MHJ"),
    ("10328", "Michael Hill Wholesale NZ Limited", "MHJ"),
    ("810328", "Michael Hill Wholesale NZ Limited.", "MHJ"),
    ("910328", "Michael Hill Wholesale NZ Limited..", "MHJ"),
    ("810014", "MICHAEL HILL WHOLESALE PTY  LTD", "MHJ"),
    ("910014", "MICHAEL HILL WHOLESALE PTY  LTD.", "MHJ"),
    ("10014", "MICHAEL HILL WHOLESALE PTY LTD", "MHJ"),
    ("610014", "MICHAEL HILL WHOLESALE PTY  LTD", "MHJ"),
    ("10126", "MAX COLOR LLC", "MAX COLOR LLC"),
    ("10259", "NEVILLE JEWELLERS", "NEVILLE"),
    ("910259", "NEVILLE JEWELLERS.", "NEVILLE"),
    ("10165", "PARAMOUNT GEMS", "PARAMOUNT"),
    ("910165", "PARAMOUNT GEMS.", "PARAMOUNT"),
    ("10076", "PROUDS JEWELLERS PTY LTD", "PROUDS"),
    ("610076", "PROUDS JEWELLERS PTY LTD.", "PROUDS"),
    ("10270", "QVC UNITED KINGDOM", "QVC"),
    ("910270", "QVC United Kingdom..", "QVC"),
    ("10019", "ROSY BLUE INC  - RBSH", "RBJ"),
    ("10020", "ROSY BLUE JEWELRY INC", "RBJ"),
    ("10042", "ROSY BLUE JEWELRY INC.", "RBJ"),
    ("10021", "ROSY BLUE INC...", "RBJ"),
    ("910099", "ZALES CANADA", "RBJ"),
    ("10100", "ZALES CANADA ((CODE 210).", "RBJ"),
    ("10099", "ZALES CANADA ((CODE 210)", "RBJ"),
    ("10295", "Transworld Enterprises Pty Ltd", "SHIELS"),
    ("610295", "Transworld Enterprises Pty Ltd .", "SHIELS"),
    ("10273", "H.  SAMUEL.", "SIGNET UK"),
    ("10043", "H. SAMUEL", "SIGNET UK"),
    ("10272", "H. SAMUEL.", "SIGNET UK"),
    ("10181", "H.SAMUEL", "SIGNET UK"),
    ("910181", "H.SAMUEL.", "SIGNET UK"),
    ("10041", "SIGNET TRADING LTD", "SIGNET UK"),
    ("10180", "SIGNET TRADING LTD.", "SIGNET UK"),
    ("910180", "SIGNET TRADING LTD...", "SIGNET UK"),
    ("10350", "SIGNET  TRADING  LTD.", "SIGNET UK"),
    ("10351", "SIGNET  TRADING  LTD..", "SIGNET UK"),
    ("910106", "LUMOS SCINTILLATION INC.", "STERLING"),
    ("10343", "Peoples Canada", "STERLING"),
    ("10106", "ROSY BLUE INC.", "STERLING"),
    ("10032", "TFG APPAREL SUPPLY CO (PTY) LTD.", "TFG"),
    ("610032", "Tfg Apparel Supply Co PTY Ltd.", "TFG"),
    ("10310", "THOM GROUP HO/MO/TRESOR COM", "THOM GROUP"),
    ("910310", "THOM GROUP HO/MO/TRESOR COM.", "THOM GROUP"),
    ("10312", "STROILI ORO SPA..", "THOM GROUP"),
    ("910312", "STROILI ORO SPA...", "THOM GROUP"),
    ("910321", "ORO VIVO.", "THOM GROUP"),
    ("10321", "OROVIVO.", "THOM GROUP"),
    ("900063", "Timepieces International Inc.", "TIMEPIECE"),
    ("10271", "OSUUSKUNTA TIMANTTISET", "TIMANTTISET"),
    ("910271", "OSUUSKUNTA TIMANTTISET.", "TIMANTTISET"),
    ("910303", "UNITY DISTRIBUTORS PTY LTD.", "UNITY"),
    ("10303", "UNITY DISTRIBUTORS PTY LTD", "UNITY"),
    ("10283", "WALLACE BISHOP PTY LTD", "WALLACE BISHOP"),
    ("910283", "WALLACE BISHOP PTY LTD.", "WALLACE BISHOP"),
    ("10256", "WALMART STORES INC", "WALMART"),
    ("910256", "WALMART STORES INC.", "WALMART"),
    ("10063", "THE SHEFFIELD ASSAY OFFICE", "WARREN JAMES"),
    ("610063", "THE SHEFFIELD ASSAY OFFICE LGD", "WARREN JAMES"),
]


def seed():
    db = SessionLocal()
    try:
        print("Seeding initial users...")
        for username, password, role in INITIAL_USERS:
            if not db.query(models.User).filter_by(username=username).first():
                db.add(
                    models.User(
                        username=username,
                        hashed_password=hash_password(password),
                        role=role,
                        is_active=True,
                    )
                )

        print("Seeding simple lookup tables...")
        simple_lookups = [
            (models.MetalType, METALS),
            (models.DiamondType, DIAMONDS),
            (models.Shape, SHAPES),
            (models.Cut, CUTS),
            (models.ColourStone, COLOUR_STONES),
            (models.Market, MARKETS),
            (models.SettingType, SETTING_TYPES),
        ]
        for model_cls, values in simple_lookups:
            for val in values:
                if not db.query(model_cls).filter_by(name=val).first():
                    db.add(model_cls(name=val))

        print("Seeding designers...")
        for code in DESIGNERS:
            if not db.query(models.Designer).filter_by(name=code).first():
                db.add(models.Designer(name=code, is_active=True))
        
        print("Seeding view types...")
        for vt_name, vt_code in VIEW_TYPES:
            if not db.query(models.ViewType).filter_by(name=vt_name).first():
                db.add(models.ViewType(name=vt_name, short_code=vt_code))

        print("Seeding design briefs...")
        for brief_name in DESIGN_BRIEFS:
            if not db.query(models.DesignBrief).filter_by(name=brief_name).first():
                db.add(models.DesignBrief(name=brief_name))
        
        print("Seeding customers...")
        for cust_num, cust_name, cust_group in CUSTOMERS:
            if not db.query(models.Customer).filter_by(customer_number=cust_num).first():
                db.add(
                    models.Customer(
                        customer_number=cust_num,
                        customer_name=cust_name or None,
                        customer_group=cust_group or None,
                    )
                )

        print("Seeding cascade category hierarchy...")
        for main_cat_name, subcategories in CASCADE_DATA.items():
            mc = db.query(models.MainCategory).filter_by(name=main_cat_name).first()
            if not mc:
                mc = models.MainCategory(name=main_cat_name)
                db.add(mc)
                db.flush()

            for cat_name, sub_info in subcategories.items():
                cat = (
                    db.query(models.Category)
                    .filter_by(name=cat_name, main_category_id=mc.id)
                    .first()
                )
                if not cat:
                    cat = models.Category(name=cat_name, main_category_id=mc.id)
                    db.add(cat)
                    db.flush()

                for s1 in sub_info.get("sub1", []):
                    if not db.query(models.Subcategory1).filter_by(name=s1, category_id=cat.id).first():
                        db.add(models.Subcategory1(name=s1, category_id=cat.id))

                for s2 in sub_info.get("sub2", []):
                    if not db.query(models.Subcategory2).filter_by(name=s2, category_id=cat.id).first():
                        db.add(models.Subcategory2(name=s2, category_id=cat.id))

        db.commit()
        print("✓ Database seeded with users, designers, customers, and master dropdown options.")
    finally:
        db.close()


if __name__ == "__main__":
    seed()