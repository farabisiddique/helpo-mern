import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Carousel } from 'react-bootstrap';
import { useAuth } from '../auth/AuthContext';
import { api } from '../api/client';
import { Stars } from '../components/Stars';

export default function Home() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [heroQuery, setHeroQuery] = useState('');

  const goWantToHelp = () => navigate('/orders');
  const goNeedHelp = () => navigate(user ? '/orders/new' : '/register');

  function onSearchSubmit(e) {
    e.preventDefault();
    const q = heroQuery.trim();
    // Universal search: lands on /search with kind tabs for Orders / Helpers / Seekers.
    navigate(`/search?kind=helpers${q ? `&q=${encodeURIComponent(q)}` : ''}`);
  }

  return (
    <>
      {/* ========== Hero ========== */}
      <section className="heroSection p-0 m-0">
        <form className="w-100 d-flex justify-content-center" onSubmit={onSearchSubmit}>
          <div className="input-group mb-3 searchFieldCont">
            <input
              type="text"
              className="form-control searchField"
              placeholder="Search HELPO — orders, helpers, seekers, skills…"
              aria-label="Search"
              value={heroQuery}
              onChange={(e) => setHeroQuery(e.target.value)}
            />
            <button type="submit" className="searchIconCont" aria-label="Search">
              <i className="bi bi-search"></i>
            </button>
          </div>
        </form>
        <div className="homePageIntro fontInter">
          Connecting Seekers And Helpers Across The World
        </div>
        <div className="homePageTagline fontInter">
          A better approach to assisting people, empowering individuals to find opportunities
        </div>
        <div className="twoHelpBtn">
          <button className="btn helpBtn fontInter whiteBtn" onClick={goWantToHelp}>
            I Want To Help
          </button>
          <button className="btn helpBtn fontInter blackBtn" onClick={goNeedHelp}>
            I Need Help
          </button>
        </div>
      </section>

      {/* ========== About Us ========== */}
      <section className="aboutUs" id="about">
        <div className="aboutUsText">
          <h1 className="aboutUsHeadline fontInter">Get To Know Us</h1>
          <p className="aboutUsDesc fontInter">
            HELPO was created with the vision of revolutionizing assistance by providing
            individuals with empowerment to find opportunities and offering businesses
            unmatched flexibility. The platform aims to bridge the gap between those
            in need of help and the resources or solutions they require, ultimately fostering
            a more collaborative and dynamic environment for both individuals and companies.
          </p>
          <button className="btn fontInter whiteBtn aboutUsDetailsBtn">About Us</button>
        </div>
        <div className="aboutUsImgCont position-relative">
          <div className="aboutUsSampleIntroBox">
            <p className="fontInter homepageSampleIntroText">
              I am a Web Developer, helping others to meet their goals
            </p>
            <u className="fontInter helpedOthers">Helped Others</u>
            <div className="followerStats">
              <div className="fStatsEach">
                <h6 className="fontInter p-0 m-0">300</h6>
                <p className="fontInter p-0 m-0 fStatsSmall">People</p>
              </div>
              <div className="fStatsEach">
                <h6 className="fontInter p-0 m-0">250</h6>
                <p className="fontInter p-0 m-0 fStatsSmall">Reviews</p>
              </div>
              <div className="fStatsEach">
                <h6 className="fontInter p-0 m-0">86%</h6>
                <p className="fontInter p-0 m-0 fStatsSmall">Ratings</p>
              </div>
              <div className="fStatsEach fStatsProPicCont">
                <img src="/img/helperProPic.png" alt="" />
              </div>
            </div>
          </div>
          <div className="aboutUsSampleFollowerBox">
            <span>300+</span>
            <span className="stars">
              <i className="bi bi-star-fill"></i>
              <i className="bi bi-star-fill"></i>
              <i className="bi bi-star-fill"></i>
              <i className="bi bi-star-fill"></i>
              <i className="bi bi-star-half"></i>
            </span>
          </div>
        </div>
      </section>

      {/* ========== Categories slider ========== */}
      <CategoriesSection />

      {/* ========== Community ========== */}
      <section className="community">
        <div className="communityTextCont">
          <h1 className="fontInter">We Believe In Building</h1>
          <h1 className="fontInter">Stronger Community</h1>
          <p className="fontInter mt-3">
            To our esteemed clients: Embrace the power of HELPO's vast network of
            independent talents to drive innovation and revolutionize your business.
            By tapping into this community, you can access a pool of skilled professionals
            that enable you to adapt and grow faster in an ever-changing market.
          </p>
          <p className="fontInter">
            To our cherished talents: Recognize your indispensable role in the success of others.
            You are the force helping to turn dreams into reality, powering businesses forward.
            At HELPO, we're not just a platform; we are a community built on collaboration,
            support, and shared success.
          </p>
          <button
            className="btn mt-4 fontInter blackBtn joinCommunityBtn"
            onClick={() => navigate(user ? '/orders' : '/register')}
          >
            Join Our Community
          </button>
        </div>
        <div className="communityImgCont">
          <img src="/img/community-image.png" alt="" />
        </div>
      </section>

      {/* ========== Reviews (real data, falls back to nothing if empty) ========== */}
      <ReviewsSection />

      {/* ========== Commitment ========== */}
      <section className="commitment">
        <div className="commitmentTextCont">
          <h1 className="fontInter text-light">Our Commitment</h1>
          <h1 className="fontInter text-light">To Clients</h1>
          <p className="fontInter text-light commitmentText mt-3">
            To our esteemed clients: Leverage this vast network of independent talents to innovate
            faster and revolutionize your business. To our cherished talents: Recognize that you're
            an invaluable cog in someone's machinery, driving them towards their dreams.
            At HELPO, we're not just a platform, we're a community.
          </p>
        </div>
        <div className="commitmentImgCont">
          <img src="/img/commitment-lady.png" alt="" />
        </div>
      </section>

      {/* ========== Footer ========== */}
      <footer className="footer" id="contact">
        <div className="logoPartFooter">
          <Link to="/" className="companyName fontInter">HELPO</Link>
        </div>
        <div className="menuPartFooter container d-flex justify-content-evenly">
          <div className="footerMenu">
            <h5>For Seekers</h5>
            <p><a href="#">How to Hire</a></p>
            <p><a href="#">Helper Marketplace</a></p>
            <p><a href="#">Project Catalog</a></p>
            <p><a href="#">Direct Contracts</a></p>
            <p><a href="#">Hire Worldwide</a></p>
          </div>
          <div className="footerMenu">
            <h5>For Helpers</h5>
            <p><a href="#">How to Find Help</a></p>
            <p><a href="#">Direct Contracts</a></p>
            <p><a href="#">Find Help Worldwide</a></p>
            <p><a href="#">Find Help in the USA</a></p>
          </div>
          <div className="footerMenu">
            <h5>Resources</h5>
            <p><a href="#">Help & Support</a></p>
            <p><a href="#">Success Stories</a></p>
            <p><a href="#">Helpo Reviews</a></p>
            <p><a href="#">Blog</a></p>
            <p><a href="#">Community</a></p>
          </div>
          <div className="footerMenu">
            <h5>Company</h5>
            <p><a href="#">About Us</a></p>
            <p><a href="#">Leadership</a></p>
            <p><a href="#">Careers</a></p>
            <p><a href="#">Press</a></p>
            <p><a href="#">Contact Us</a></p>
            <p><a href="#">Trust, Safety & Security</a></p>
          </div>
        </div>
        <div className="socialPartFooter">
          <div className="socialBoxCont">
            <h3 className="m-0">Follow Us</h3>
            <a href="https://www.facebook.com/profile.php?id=61566815727675" target="_blank" rel="noreferrer" className="socialBox"><i className="bi bi-facebook"></i></a>
            <a href="https://www.instagram.com/helpothergrowtogether" target="_blank" rel="noreferrer" className="socialBox"><i className="bi bi-instagram"></i></a>
            <a href="https://x.com/helpothergrow" target="_blank" rel="noreferrer" className="socialBox"><i className="bi bi-twitter-x"></i></a>
          </div>
        </div>
      </footer>
    </>
  );
}

function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

function CategoriesSection() {
  const [cats, setCats] = useState(null);

  useEffect(() => {
    fetch('/api/categories')
      .then((r) => r.json())
      .then((d) => setCats(d.categories || []))
      .catch(() => setCats([]));
  }, []);

  // Hide the section entirely if the platform has no categories yet (rather than
  // showing an awkward empty carousel).
  if (cats === null || cats.length === 0) {
    if (cats === null) return null;
    return null;
  }

  const slides = chunk(cats, 4);

  return (
    <section className="categories">
      <div className="categoryHeadlineCont">
        <h1 className="fontInter">We Elevate Work to New Heights</h1>
        <p className="fontInter">
          Pick a category to find helpers ready to tackle it.
          <br />Or browse them all — there's someone for every project.
        </p>
      </div>
      <div className="categorySliderCont container my-4">
        <Carousel indicators={false} interval={null}>
          {slides.map((slide, i) => (
            <Carousel.Item key={i}>
              <div className="row">
                {slide.map((c, j) => {
                  // Rotate through the 4 slider images so the cards always have a visual.
                  const imgN = ((i * 4 + j) % 4) + 1;
                  return (
                    <div key={c.slug} className="col-md-3 col-sm-6">
                      <Link to={`/helpers?category=${encodeURIComponent(c.slug)}`} className="card catSlideCard text-decoration-none text-dark">
                        <img src={`/img/sliderimg${imgN}.jpg`} className="card-img-top" alt="" />
                        <div className="card-body">
                          <h5 className="card-title">{c.name}</h5>
                          <p className="card-text">{c.description || `Find helpers for ${c.name.toLowerCase()}.`}</p>
                        </div>
                      </Link>
                    </div>
                  );
                })}
              </div>
            </Carousel.Item>
          ))}
        </Carousel>
      </div>
    </section>
  );
}

function ReviewsSection() {
  const [reviews, setReviews] = useState(null);

  useEffect(() => {
    api('/reviews/featured?limit=6', { auth: false })
      .then((data) => setReviews(data.reviews))
      .catch(() => setReviews([]));
  }, []);

  if (!reviews || reviews.length === 0) return null;

  const slides = chunk(reviews, 3);

  return (
    <section className="reviews">
      <div className="reviewHeadlineCont">
        <p className="mb-0 pb-0 fontInter">Customer Testimonials</p>
        <h1 className="fontInter">What They Have To Say</h1>
      </div>
      <div className="reviewCont container">
        <Carousel indicators={false} interval={null}>
          {slides.map((slide, i) => (
            <Carousel.Item key={i}>
              <div className="row d-flex justify-content-evenly">
                {slide.map((r) => <Testimonial key={r._id} review={r} />)}
              </div>
            </Carousel.Item>
          ))}
        </Carousel>
      </div>
    </section>
  );
}

function Testimonial({ review }) {
  const r = review.reviewerId || {};
  const initials = (r.name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join('') || '?';

  return (
    <div className="col-md-3 col-sm-6">
      <div className="testimonial-item">
        <div className="profile-info">
          {r.avatarUrl
            ? <img src={r.avatarUrl} alt={r.name} />
            : <div
                style={{
                  width: 70, height: 70, borderRadius: '50%', flexShrink: 0,
                  background: 'linear-gradient(135deg, #4f46e5, #7c3aed)',
                  color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '1.3rem', fontWeight: 700,
                }}
              >{initials}</div>
          }
          <div className="profile-info-text">
            <h5>{r.name}</h5>
            <p>{r.designation || ''}</p>
            <Stars value={review.rating} />
          </div>
        </div>
        <p className="testimonial-text">
          {review.text ? `"${review.text}"` : null}
        </p>
      </div>
    </div>
  );
}
